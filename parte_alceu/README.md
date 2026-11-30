# Láctea Sul

Sistema Web desenvolvido para auxiliar no gerenciamento e controle dos processos internos da Láctea Sul, reunindo funcionalidades de estoque, produção, qualidade, expedição e rastreabilidade.

## Tecnologias Utilizadas

- HTML
- CSS
- JavaScript
- Node.js
- Express
- MySQL

## Estrutura do projeto

```text
lactea_sul/
│
├── parte_alceu/
│   ├── backend/
│   │   ├── db.js
│   │   ├── server.js
│   │   ├── package.json
│   │   └── package-lock.json
│   │
│   ├── frontend/
│   │   ├── index.html
│   │   ├── style.css
│   │   ├── script.js
│   │   ├── qrcode.js
│   │   └── img/
│   │       └── logo.png
│   │
│   ├── database.sql
│   └── README.md
│
└── ...
```

## Funcionalidades

- **Estoque:** gerenciamento dos produtos e controle de estoque.
- **Produção:** acompanhamento dos processos produtivos.
- **Qualidade:** registro e gerenciamento das análises de qualidade.
- **Expedição:** controle dos processos de expedição.
- **Rastreabilidade:** acompanhamento das informações dos produtos.
- **Cadastros:** gerenciamento das informações utilizadas pelo sistema.

## Configuração do Banco de Dados

1. Abra o MySQL Workbench.
2. Conecte-se ao servidor MySQL.
3. Abra o arquivo `database.sql`.
4. Execute o script para criar e configurar o banco de dados.
5. Verifique se o banco de dados `lactea_sul` foi criado corretamente.

## Instalação e Execução

### 1. Clone o repositório

```bash
git clone https://github.com/gustavo-cenci/lactea_sul.git
```

### 2. Acesse a pasta do backend

```bash
cd lactea_sul/parte_alceu/backend
```

### 3. Instale as dependências

```bash
npm install
```

### 4. Configure a conexão com o banco de dados

Verifique as configurações de conexão no arquivo `db.js`:

- Host: localhost
- Porta: 3306
- Usuário: seu usuário MySQL
- Senha: sua senha MySQL
- Banco de dados: lactea_sul

Certifique-se de que as credenciais correspondem à configuração do seu MySQL.

### 5. Inicie o servidor

```bash
node server.js
```

## Desenvolvedor

**Nome:** Gustavo Cenci

**Turma:** ADS 2026

**Curso:** Técnico em Desenvolvimento de Sistemas

**Instituição:** SENAI - Santa Catarina
