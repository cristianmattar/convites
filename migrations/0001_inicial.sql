-- Um evento é uma página de convite com a própria lista de nomes.
-- O conteúdo (textos, datas, valor, fotos) fica em "dados", como JSON validado pelo Worker.
CREATE TABLE eventos (
  slug          TEXT    PRIMARY KEY,
  dados         TEXT    NOT NULL,
  -- Quando 1, a lista de quem vai aparece na página do convite. Começa oculta.
  lista_publica INTEGER NOT NULL DEFAULT 0 CHECK (lista_publica IN (0, 1)),
  criado_em     INTEGER NOT NULL,
  atualizado_em INTEGER NOT NULL
) WITHOUT ROWID;

-- Uma inscrição é um grupo de pessoas que entra na lista de uma vez só.
-- Em evento pago, ela corresponde a uma cobrança no Mercado Pago.
-- Só entram na lista os nomes de inscrições com situação "pago" (em evento gratuito, a presença confirmada).
CREATE TABLE inscricoes (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  evento         TEXT    NOT NULL REFERENCES eventos(slug),
  -- Referência própria, enviada ao Mercado Pago e usada no endereço de retorno.
  referencia     TEXT    NOT NULL UNIQUE,
  -- Identificador da ordem no Mercado Pago. Nulo enquanto a ordem não foi criada,
  -- nas inscrições lançadas pelo anfitrião e nas de evento gratuito.
  ordem_id       TEXT    UNIQUE COLLATE NOCASE,
  -- "manual" é a inscrição lançada pelo anfitrião. "gratis" é a confirmação em evento sem cobrança.
  meio           TEXT    NOT NULL CHECK (meio IN ('pix', 'cartao', 'manual', 'gratis')),
  -- Só nas inscrições por fora: como a pessoa combinou de pagar o anfitrião.
  forma          TEXT    CHECK (forma IN ('pix', 'dinheiro', 'transferencia', 'isento')),
  parcelas       INTEGER NOT NULL DEFAULT 1 CHECK (parcelas BETWEEN 1 AND 12),
  valor_centavos INTEGER NOT NULL CHECK (valor_centavos >= 0),
  situacao       TEXT    NOT NULL DEFAULT 'criado'
                 CHECK (situacao IN ('criado', 'pago', 'falhou', 'cancelado', 'estornado')),
  checkout_url   TEXT,
  -- E-mail informado por quem abriu a cobrança. Vazio nas demais inscrições.
  email          TEXT,
  -- Endereço de quem abriu a inscrição, usado só para limitar a criação em excesso.
  ip             TEXT    NOT NULL DEFAULT '',
  criado_em      INTEGER NOT NULL,
  atualizado_em  INTEGER NOT NULL
);
CREATE INDEX inscricoes_evento ON inscricoes (evento, situacao);
CREATE INDEX inscricoes_criado_em ON inscricoes (criado_em);

CREATE TABLE pessoas (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  inscricao_id INTEGER NOT NULL REFERENCES inscricoes(id) ON DELETE CASCADE,
  nome         TEXT    NOT NULL COLLATE NOCASE
);
CREATE INDEX pessoas_inscricao ON pessoas (inscricao_id);

-- Parcelas que o anfitrião já recebeu de uma inscrição por fora. Uma linha por parcela paga.
CREATE TABLE parcelas_por_fora (
  inscricao_id INTEGER NOT NULL REFERENCES inscricoes(id) ON DELETE CASCADE,
  numero       INTEGER NOT NULL CHECK (numero BETWEEN 1 AND 12),
  pago_em      INTEGER NOT NULL,
  PRIMARY KEY (inscricao_id, numero)
);

-- Fotos dos eventos. O navegador do anfitrião reduz cada foto antes de enviar,
-- então cada linha fica bem abaixo do limite de tamanho do banco.
CREATE TABLE imagens (
  id        TEXT    PRIMARY KEY,
  evento    TEXT    NOT NULL REFERENCES eventos(slug),
  tipo      TEXT    NOT NULL CHECK (tipo IN ('image/jpeg', 'image/webp')),
  dados     BLOB    NOT NULL,
  -- Versão menor, usada nas miniaturas da galeria.
  miniatura BLOB,
  criado_em INTEGER NOT NULL
) WITHOUT ROWID;
CREATE INDEX imagens_evento ON imagens (evento);

-- Registro das tentativas de entrada no painel que falharam.
-- Serve para bloquear por um tempo quem erra a chave várias vezes seguidas.
CREATE TABLE tentativas_de_login (
  ip      TEXT    NOT NULL,
  momento INTEGER NOT NULL
);
CREATE INDEX tentativas_de_login_momento ON tentativas_de_login (momento);
