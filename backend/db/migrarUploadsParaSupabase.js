/* =======================================================================
   B.I.P. — Migração única: disco local → Supabase Storage
   Roda UMA VEZ pra copiar os arquivos que hoje só existem no disco
   (local ou do Render) pro Supabase Storage, usando o mesmo caminho
   relativo que já está salvo nas colunas do banco (musicas.caminho,
   documentos.caminho_arquivo, documentos.imagem_capa, agentes.foto).
   Depois disso o código passa a ler tudo do Supabase Storage — então
   rode este script ANTES de fazer o deploy da versão nova, no mesmo
   lugar onde os arquivos originais estão (ex: shell do Render, se foi
   lá que você fez os uploads).

   Uso:
     node backend/db/migrarUploadsParaSupabase.js
   ======================================================================= */

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { dbAll } = require('./database');
const { supabase, BUCKET } = require('../lib/supabaseStorage');

const UPLOAD_ROOT = path.join(__dirname, '..', '..', 'uploads');

async function enviarSeExistirLocal(caminhoRelativo, origem) {
  if (!caminhoRelativo) return;
  const caminhoLocal = path.join(UPLOAD_ROOT, caminhoRelativo);

  if (!fs.existsSync(caminhoLocal)) {
    console.log(`  [PULEI] ${origem}: "${caminhoRelativo}" não existe localmente.`);
    return;
  }

  const buffer = fs.readFileSync(caminhoLocal);
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(caminhoRelativo, buffer, { upsert: true });

  if (error) {
    console.error(`  [ERRO] ${origem}: "${caminhoRelativo}" — ${error.message}`);
  } else {
    console.log(`  [OK] ${origem}: "${caminhoRelativo}" enviado.`);
  }
}

async function migrar() {
  console.log('=======================================================');
  console.log('  Migrando uploads/ locais para o Supabase Storage');
  console.log(`  Bucket: ${BUCKET}`);
  console.log('=======================================================');

  const musicas = await dbAll(`SELECT caminho FROM musicas`);
  console.log(`\nMúsicas (${musicas.length}):`);
  for (const m of musicas) await enviarSeExistirLocal(m.caminho, 'música');

  const documentos = await dbAll(`SELECT caminho_arquivo, imagem_capa FROM documentos`);
  console.log(`\nDocumentos (${documentos.length}):`);
  for (const d of documentos) {
    await enviarSeExistirLocal(d.caminho_arquivo, 'documento');
    await enviarSeExistirLocal(d.imagem_capa, 'capa');
  }

  const agentes = await dbAll(`SELECT foto FROM agentes WHERE foto IS NOT NULL`);
  console.log(`\nFotos de agentes (${agentes.length}):`);
  for (const a of agentes) await enviarSeExistirLocal(a.foto, 'foto de agente');

  console.log('\n=======================================================');
  console.log('  Migração concluída.');
  console.log('=======================================================');
  process.exit(0);
}

migrar().catch((err) => {
  console.error('[FATAL] Migração falhou:', err);
  process.exit(1);
});
