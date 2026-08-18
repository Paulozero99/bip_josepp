/* =======================================================================
   B.I.P. — Configuração de upload de arquivos (Multer)
   Os arquivos NÃO são mais salvos em disco local: o Multer só recebe o
   upload em memória (buffer) e quem envia pro destino final (Supabase
   Storage) são as rotas, via backend/lib/supabaseStorage.js. Isso evita
   depender do sistema de arquivos do servidor (que no Render é efêmero
   sem disco pago, e nunca existe igual entre local e produção).
   ======================================================================= */

const path = require('path');
const multer = require('multer');

const PASTAS_POR_TIPO = {
  '.pdf': 'documentos',
  '.txt': 'documentos',
  '.png': 'imagens',
  '.jpg': 'imagens',
  '.jpeg': 'imagens',
  '.webp': 'imagens',
  '.gif': 'imagens',
  '.mp3': 'audios',
  '.wav': 'audios',
  '.ogg': 'audios',
  '.mp4': 'videos',
  '.webm': 'videos'
};

function extensaoPermitida(nomeArquivo) {
  const ext = path.extname(nomeArquivo).toLowerCase();
  return PASTAS_POR_TIPO[ext] || null;
}

// Todos os uploads ficam em memória (req.file.buffer) até serem
// enviados pro Supabase Storage dentro do handler da rota.
const memoria = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  if (extensaoPermitida(file.originalname)) {
    return cb(null, true);
  }
  cb(new Error('Tipo de arquivo não permitido.'));
};

const upload = multer({
  storage: memoria,
  fileFilter,
  limits: { fileSize: 200 * 1024 * 1024 } // 200MB — ajuste conforme necessário
});

// Upload específico para foto de agente (apenas imagens)
const uploadFotoAgente = multer({
  storage: memoria,
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const permitido = ['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext);
    cb(permitido ? null : new Error('Envie uma imagem válida.'), permitido);
  },
  limits: { fileSize: 10 * 1024 * 1024 }
});

// Upload específico para músicas do Sistema de Músicas (admin) — apenas áudio
const uploadMusica = multer({
  storage: memoria,
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const permitido = ['.mp3', '.wav', '.ogg'].includes(ext);
    cb(permitido ? null : new Error('Envie um arquivo de áudio válido (.mp3, .wav, .ogg).'), permitido);
  },
  limits: { fileSize: 50 * 1024 * 1024 }
});

// Upload específico para capa de documento (opcional, ex.: capa de PDF) — apenas imagens
const uploadCapa = multer({
  storage: memoria,
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const permitido = ['.png', '.jpg', '.jpeg', '.webp'].includes(ext);
    cb(permitido ? null : new Error('Envie uma imagem válida para a capa (.png, .jpg, .jpeg, .webp).'), permitido);
  },
  limits: { fileSize: 10 * 1024 * 1024 }
});

// Upload de documento (arquivo principal + capa opcional) em um único formulário
const uploadDocumentoComCapa = multer({
  storage: memoria,
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (file.fieldname === 'capa') {
      const ok = ['.png', '.jpg', '.jpeg', '.webp'].includes(ext);
      return cb(ok ? null : new Error('Capa inválida. Use .png, .jpg, .jpeg ou .webp.'), ok);
    }
    if (extensaoPermitida(file.originalname)) return cb(null, true);
    cb(new Error('Tipo de arquivo não permitido.'));
  },
  limits: { fileSize: 200 * 1024 * 1024 }
});

module.exports = {
  upload, uploadFotoAgente, uploadMusica, uploadCapa, uploadDocumentoComCapa,
  PASTAS_POR_TIPO, extensaoPermitida
};
