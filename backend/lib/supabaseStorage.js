/* =======================================================================
   B.I.P. — Cliente do Supabase Storage
   Centraliza todo o acesso ao bucket de arquivos (músicas, documentos,
   capas, fotos de agentes). Substitui o antigo armazenamento em disco
   local (pasta /uploads), que era efêmero no Render e não existia na
   máquina de quem rodava o projeto localmente.

   Requer duas variáveis de ambiente (ver .env.example):
     SUPABASE_URL               — URL do projeto Supabase
     SUPABASE_SERVICE_ROLE_KEY  — chave "service_role" (NUNCA a "anon"),
                                   necessária pra escrever/ler no bucket
                                   a partir do servidor sem depender de
                                   políticas de RLS de usuário.
   Opcional:
     SUPABASE_BUCKET — nome do bucket (padrão: "bip-uploads")
   ======================================================================= */

const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const BUCKET = process.env.SUPABASE_BUCKET || 'bip-uploads';

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.warn(
    '[SUPABASE STORAGE] SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY não configurados. ' +
    'Uploads e leitura de arquivos vão falhar até isso ser preenchido no .env.'
  );
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false }
});

/** Gera um nome de arquivo único, preservando a extensão original. */
function gerarNomeArquivo(originalname, prefixo) {
  const ext = path.extname(originalname).toLowerCase();
  return `${prefixo}-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
}

/**
 * Envia um arquivo (buffer do multer memoryStorage) para uma "pasta"
 * lógica dentro do bucket. Retorna o caminho relativo salvo
 * (ex: "audios/musica-1723490001-482930.mp3"), que é o mesmo formato
 * que já era guardado nas colunas *_arquivo / caminho do banco.
 */
async function enviarArquivo(file, pasta, prefixo) {
  const nomeArquivo = gerarNomeArquivo(file.originalname, prefixo || pasta.replace(/s$/, ''));
  const caminho = `${pasta}/${nomeArquivo}`;

  const { error } = await supabase.storage.from(BUCKET).upload(caminho, file.buffer, {
    contentType: file.mimetype || 'application/octet-stream',
    upsert: false
  });

  if (error) {
    throw new Error(`Falha ao enviar arquivo para o Supabase Storage: ${error.message}`);
  }

  return caminho;
}

/** Remove um arquivo do bucket. Não lança erro se ele já não existir (idempotente). */
async function removerArquivo(caminho) {
  if (!caminho) return;
  const { error } = await supabase.storage.from(BUCKET).remove([caminho]);
  if (error) {
    console.error(`[SUPABASE STORAGE] Falha ao remover "${caminho}":`, error.message);
  }
}

/**
 * Gera uma URL temporária e assinada pra servir o arquivo direto do
 * Supabase (funciona mesmo com o bucket privado). Use isso pra tocar
 * música, exibir imagens/PDFs, etc. — sempre com curta validade.
 *
 * opcoes.download: se for uma string, força download com esse nome de
 * arquivo (equivalente ao antigo res.download com nome customizado).
 */
async function urlAssinada(caminho, segundosValidade = 60, opcoes = {}) {
  const params = opcoes.download ? { download: opcoes.download } : undefined;
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(caminho, segundosValidade, params);

  if (error) {
    throw new Error(`Falha ao gerar URL do arquivo "${caminho}": ${error.message}`);
  }
  return data.signedUrl;
}

/** Verifica se um arquivo existe no bucket (usa list() porque o SDK não tem "exists" direto). */
async function arquivoExiste(caminho) {
  if (!caminho) return false;
  const pasta = path.posix.dirname(caminho);
  const nome = path.posix.basename(caminho);
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .list(pasta === '.' ? '' : pasta, { search: nome });
  if (error) return false;
  return !!(data && data.some((f) => f.name === nome));
}

module.exports = {
  supabase,
  BUCKET,
  enviarArquivo,
  removerArquivo,
  urlAssinada,
  arquivoExiste
};
