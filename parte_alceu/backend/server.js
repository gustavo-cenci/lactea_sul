const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const path = require('path');
const db = require('./db');

const app = express();
app.use(cors());
app.use(express.json());

function validarProduto(dados) {
    if(!dados.nome?.trim() || !dados.categoria?.trim() || !dados.unidade_medida?.trim()) {
        return 'Todos os campos são obrigatórios!';
    }
    if(!Number.isFinite(Number(dados.validade_dias)) || Number(dados.validade_dias) <= 0) {
        return 'Informe uma validade válida!';
    }
    return null;
}

function validarFornecedor(dados) {
    if(!dados.nome?.trim() || !dados.cnpj?.trim() || !dados.cidade?.trim()) {
        return 'Todos os campos são obrigatórios!';
    }
    return null;
}

function validarCliente(dados) {
    if(!dados.nome?.trim() || !dados.cpf_cnpj?.trim() || !dados.cidade?.trim()) {
        return 'Todos os campos são obrigatórios!';
    }
    return null;
}

function validarOrdem(dados) {
    if(!dados.data_inicio || !dados.data_final) {
        return 'Todos os campos são obrigatórios!';
    }
    if(!Number.isFinite(Number(dados.quantidade_planejada)) || Number(dados.quantidade_planejada) <= 0) {
        return 'Informe uma quantidade válida!';
    }
    if(dados.data_final < dados.data_inicio) {
        return 'A data final não pode ser antes da data de início!';
    }
    return null;
}

const sessoes = {};

app.post('/api/login', async (req, res) => {
    try {
        const { email, senha } = req.body;

        if(!email || !senha) {
            return res.status(400).json({ mensagem: 'Informe o e-mail e a senha!' });
        }

        const q = 'SELECT * FROM usuario WHERE email = ?';
        const [data] = await db.query(q, [email]);
        const usuario = data[0];

        if(!usuario || usuario.status !== 'Ativo') {
            return res.status(401).json({ mensagem: 'E-mail ou senha inválidos.' });
        }

        const senhaCorreta = (usuario.senha_hash === crypto.createHash('sha256').update(senha).digest('hex')) || (usuario.senha_hash === senha);

        if(!senhaCorreta) {
            return res.status(401).json({ mensagem: 'E-mail ou senha inválidos.' });
        }

        const token = crypto.randomUUID();
        const dados = { id_usuario: usuario.id_usuario, nome: usuario.nome, perfil: usuario.perfil };
        sessoes[token] = dados;

        return res.status(200).json({ token: token, usuario: dados });
    }
    catch(err) {
        console.error(err);
        return res.status(500).json({ mensagem: `Erro no servidor: ${err.message}` });
    }
});

app.use('/api', (req, res, next) => {
    const token = (req.headers.authorization || '').replace('Bearer ', '');
    const usuario = sessoes[token];

    if(!usuario) {
        return res.status(401).json({ mensagem: 'Sessão expirada. Faça login novamente.' });
    }
    req.usuario = usuario;
    next();
});

app.get('/api/sessao', (req, res) => {
    return res.status(200).json({
        usuario: req.usuario
    });
});

function exigirPerfil(...perfis) {
    return (req, res, next) => {
        if(!perfis.includes(req.usuario.perfil)) {
            return res.status(403).json({ mensagem: 'Seu perfil não tem permissão para isso.' });
        }
        next();
    };
}

app.get('/api/produtos', async (req, res) => {
    try {
        const q = 'SELECT * FROM produto ORDER BY nome';
        const [data] = await db.query(q);

        return res.status(200).json(data);
    }
    catch(err) {
        console.error(err);
        return res.status(500).json({ mensagem: `Erro no servidor: ${err.message}` });
    }
});

app.post('/api/produtos', exigirPerfil('Administrador'), async (req, res) => {
    try {
        const erroValidacao = validarProduto(req.body);

        if(erroValidacao) {
            return res.status(400).json({ mensagem: erroValidacao });
        }

        const q = 'INSERT INTO produto (nome, categoria, unidade_medida, validade_dias, status) VALUES (?, ?, ?, ?, ?)';
        const values = [req.body.nome, req.body.categoria, req.body.unidade_medida, Number(req.body.validade_dias), 'Ativo'];
        const [resultado] = await db.query(q, values);

        return res.status(201).json({ id_produto: resultado.insertId });
    }
    catch(err) {
        console.error(err);
        return res.status(500).json({ mensagem: `Erro no servidor: ${err.message}` });
    }
});

app.put('/api/produtos/:id', exigirPerfil('Administrador'), async (req, res) => {
    try {
        const erroValidacao = validarProduto(req.body);

        if (erroValidacao) {
            return res.status(400).json({ mensagem: erroValidacao });
        }

        const q = 'UPDATE produto SET nome = ?, categoria = ?, unidade_medida = ?, validade_dias = ?, status = ? WHERE id_produto = ?';
        const values = [req.body.nome, req.body.categoria, req.body.unidade_medida, Number(req.body.validade_dias), req.body.status];
        const [resultado] = await db.query(q, [...values, req.params.id]);

        if(resultado.affectedRows === 0) {
            return res.status(404).json({ mensagem: 'Produto não encontrado.' });
        }
        return res.status(200).json({ ok: true });
    }
    catch(err) {
        console.error(err);
        return res.status(500).json({ mensagem: `Erro no servidor: ${err.message}` });
    }
});

app.delete('/api/produtos/:id', exigirPerfil('Administrador'), async (req, res) => {
    try {
        const q = 'DELETE FROM produto WHERE id_produto = ?';
        const [resultado] = await db.query(q, [req.params.id]);

        if(resultado.affectedRows === 0) {
            return res.status(404).json({ mensagem: 'Produto não encontrado.' });
        }
        return res.status(200).json({ ok: true });
    }
    catch(err) {
        if(err.code === 'ER_ROW_IS_REFERENCED_2') {
            return res.status(400).json({ mensagem: 'Não dá para excluir: já existem lotes deste produto. Edite o produto e deixe como Inativo.' });
        }
        console.error(err);
        return res.status(500).json({ mensagem: `Erro no servidor: ${err.message}` });
    }
});

app.get('/api/fornecedores', async (req, res) => {
    try {
        const q = 'SELECT * FROM fornecedor ORDER BY nome';
        const [data] = await db.query(q);

        return res.status(200).json(data);
    }
    catch(err) {
        console.error(err);
        return res.status(500).json({ mensagem: `Erro no servidor: ${err.message}` });
    }
});

app.post('/api/fornecedores', exigirPerfil('Administrador'), async (req, res) => {
    try {
        const erroValidacao = validarFornecedor(req.body);

        if(erroValidacao) {
            return res.status(400).json({ mensagem: erroValidacao });
        }

        const q = 'INSERT INTO fornecedor (nome, cnpj, telefone, cidade) VALUES (?, ?, ?, ?)';
        const values = [req.body.nome, req.body.cnpj, req.body.telefone || null, req.body.cidade];
        const [resultado] = await db.query(q, values);

        return res.status(201).json({ id_fornecedor: resultado.insertId });
    }
    catch(err) {
        console.error(err);
        return res.status(500).json({ mensagem: `Erro no servidor: ${err.message}` });
    }
});

app.put('/api/fornecedores/:id', exigirPerfil('Administrador'), async (req, res) => {
    try {
        const erroValidacao = validarFornecedor(req.body);

        if(erroValidacao) {
            return res.status(400).json({ mensagem: erroValidacao });
        }

        const q = 'UPDATE fornecedor SET nome = ?, cnpj = ?, telefone = ?, cidade = ? WHERE id_fornecedor = ?';
        const values = [req.body.nome, req.body.cnpj, req.body.telefone || null, req.body.cidade];
        const [resultado] = await db.query(q, [...values, req.params.id]);

        if(resultado.affectedRows === 0) {
            return res.status(404).json({ mensagem: 'Fornecedor não encontrado.' });
        }
        return res.status(200).json({ ok: true });
    }
    catch(err) {
        console.error(err);
        return res.status(500).json({ mensagem: `Erro no servidor: ${err.message}` });
    }
});

app.delete('/api/fornecedores/:id', exigirPerfil('Administrador'), async (req, res) => {
    try {
        const q = 'DELETE FROM fornecedor WHERE id_fornecedor = ?';
        const [resultado] = await db.query(q, [req.params.id]);

        if(resultado.affectedRows === 0) {
            return res.status(404).json({ mensagem: 'Fornecedor não encontrado.' });
        }
        return res.status(200).json({ ok: true });
    }
    catch (err) {
        if(err.code === 'ER_ROW_IS_REFERENCED_2') {
            return res.status(400).json({ mensagem: 'Não dá para excluir: já existem lotes deste fornecedor.' });
        }
        console.error(err);
        return res.status(500).json({ mensagem: `Erro no servidor: ${err.message}` });
    }
});

app.get('/api/clientes', exigirPerfil('Administrador', 'Supervisor', 'Operador'), async (req, res) => {
    try {
        const q = 'SELECT * FROM cliente ORDER BY nome';
        const [data] = await db.query(q);

        return res.status(200).json(data);
    }
    catch (err) {
        console.error(err);
        return res.status(500).json({ mensagem: `Erro no servidor: ${err.message}` });
    }
});

app.post('/api/clientes', exigirPerfil('Administrador'), async (req, res) => {
    try {
        const erroValidacao = validarCliente(req.body);

        if (erroValidacao) {
            return res.status(400).json({ mensagem: erroValidacao });
        }

        const q = 'INSERT INTO cliente (nome, cpf_cnpj, telefone, cidade) VALUES (?, ?, ?, ?)';
        const values = [req.body.nome, req.body.cpf_cnpj, req.body.telefone || null, req.body.cidade];
        const [resultado] = await db.query(q, values);

        return res.status(201).json({ id_cliente: resultado.insertId });
    }
    catch (err) {
        console.error(err);
        return res.status(500).json({ mensagem: `Erro no servidor: ${err.message}` });
    }
});

app.put('/api/clientes/:id', exigirPerfil('Administrador'), async (req, res) => {
    try {
        const erroValidacao = validarCliente(req.body);

        if (erroValidacao) {
            return res.status(400).json({ mensagem: erroValidacao });
        }

        const q = 'UPDATE cliente SET nome = ?, cpf_cnpj = ?, telefone = ?, cidade = ? WHERE id_cliente = ?';
        const values = [req.body.nome, req.body.cpf_cnpj, req.body.telefone || null, req.body.cidade];
        const [resultado] = await db.query(q, [...values, req.params.id]);

        if(resultado.affectedRows === 0) {
            return res.status(404).json({ mensagem: 'Cliente não encontrado.' });
        }
        return res.status(200).json({ ok: true });
    }
    catch(err) {
        console.error(err);
        return res.status(500).json({ mensagem: `Erro no servidor: ${err.message}` });
    }
});

app.delete('/api/clientes/:id', exigirPerfil('Administrador'), async (req, res) => {
    try {
        const q = 'DELETE FROM cliente WHERE id_cliente = ?';
        const [resultado] = await db.query(q, [req.params.id]);

        if (resultado.affectedRows === 0) {
            return res.status(404).json({ mensagem: 'Cliente não encontrado.' });
        }
        return res.status(200).json({ ok: true });
    }
    catch (err) {
        if (err.code === 'ER_ROW_IS_REFERENCED_2') {
            return res.status(400).json({ mensagem: 'Não dá para excluir: este cliente já tem expedições.' });
        }
        console.error(err);
        return res.status(500).json({ mensagem: `Erro no servidor: ${err.message}` });
    }
});

app.get('/api/usuarios', exigirPerfil('Administrador'), async (req, res) => {
    try {
        const q = 'SELECT id_usuario, nome, email, perfil, status FROM usuario ORDER BY nome';
        const [data] = await db.query(q);

        return res.status(200).json(data);
    }
    catch(err) {
        console.error(err);
        return res.status(500).json({ mensagem: `Erro no servidor: ${err.message}` });
    }
});

app.post('/api/usuarios', exigirPerfil('Administrador'), async (req, res) => {
    try {
        if(!req.body.nome?.trim() || !req.body.email?.trim() || !req.body.senha?.trim()) {
            return res.status(400).json({ mensagem: 'Todos os campos são obrigatórios!' });
        }

        if(!['Administrador', 'Supervisor', 'Operador'].includes(req.body.perfil)) {
            return res.status(400).json({ mensagem: 'Perfil de usuário inválido!' });
        }

        const q = 'INSERT INTO usuario (nome, email, senha_hash, perfil, status) VALUES (?, ?, ?, ?, ?)';
        const values = [req.body.nome, req.body.email, crypto.createHash('sha256').update(req.body.senha).digest('hex'), req.body.perfil, 'Ativo'];
        const [resultado] = await db.query(q, values);

        return res.status(201).json({ id_usuario: resultado.insertId });
    }
    catch (err) {
        if(err.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ mensagem: 'Já existe um usuário com esse e-mail!' });
        }
        console.error(err);
        return res.status(500).json({ mensagem: `Erro no servidor: ${err.message}` });
    }
});

app.put('/api/usuarios/:id', exigirPerfil('Administrador'), async (req, res) => {
    try {
        if(!req.body.nome?.trim() || !req.body.email?.trim()) {
            return res.status(400).json({ mensagem: 'Todos os campos são obrigatórios!' });
        }

        if(!['Administrador', 'Supervisor', 'Operador'].includes(req.body.perfil)) {
            return res.status(400).json({ mensagem: 'Perfil de usuário inválido!' });
        }

        const eleMesmo = Number(req.params.id) === req.usuario.id_usuario;

        if(eleMesmo && req.body.status === 'Inativo') {
            return res.status(400).json({ mensagem: 'Você não pode inativar o seu próprio usuário.' });
        }
        if(eleMesmo && req.body.perfil !== 'Administrador') {
            return res.status(400).json({ mensagem: 'Você não pode tirar o seu próprio perfil de Administrador.' });
        }

        let q = 'UPDATE usuario SET nome = ?, email = ?, perfil = ?, status = ? WHERE id_usuario = ?';
        let values = [req.body.nome, req.body.email, req.body.perfil, req.body.status];

        if(req.body.senha) {
            q = 'UPDATE usuario SET nome = ?, email = ?, perfil = ?, status = ?, senha_hash = ? WHERE id_usuario = ?';
            values = [req.body.nome, req.body.email, req.body.perfil, req.body.status, crypto.createHash('sha256').update(req.body.senha).digest('hex')];
        }

        const [resultado] = await db.query(q, [...values, req.params.id]);

        if (resultado.affectedRows === 0) {
            return res.status(404).json({ mensagem: 'Usuário não encontrado.' });
        }
        return res.status(200).json({ ok: true });
    }
    catch(err) {
        if (err.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ mensagem: 'Já existe um usuário com esse e-mail!' });
        }
        console.error(err);
        return res.status(500).json({ mensagem: `Erro no servidor: ${err.message}` });
    }
});

app.delete('/api/usuarios/:id', exigirPerfil('Administrador'), async (req, res) => {
    if (Number(req.params.id) === req.usuario.id_usuario) {
        return res.status(400).json({ mensagem: 'Você não pode excluir o seu próprio usuário.' });
    }
    try {
        const q = 'DELETE FROM usuario WHERE id_usuario = ?';
        const [resultado] = await db.query(q, [req.params.id]);

        if (resultado.affectedRows === 0) {
            return res.status(404).json({ mensagem: 'Usuário não encontrado.' });
        }
        return res.status(200).json({ ok: true });
    }
    catch (err) {
        if (err.code === 'ER_ROW_IS_REFERENCED_2') {
            return res.status(400).json({ mensagem: 'Não dá para excluir: este usuário já registrou ordens, análises ou expedições. Edite e deixe como Inativo.' });
        }
        console.error(err);
        return res.status(500).json({ mensagem: `Erro no servidor: ${err.message}` });
    }
});

app.get('/api/ordens', async (req, res) => {
    try {
        const q = `SELECT o.*, u.nome AS responsavel FROM ordem_producao o JOIN usuario u ON u.id_usuario = o.id_usuario ORDER BY o.id_ordem DESC`;
        const [data] = await db.query(q);

        return res.status(200).json(data);
    }
    catch(err) {
        console.error(err);
        return res.status(500).json({ mensagem: `Erro no servidor: ${err.message}` });
    }
});

app.post('/api/ordens', async (req, res) => {
    try {
        const erroValidacao = validarOrdem(req.body);

        if(erroValidacao) {
            return res.status(400).json({ mensagem: erroValidacao });
        }

        const q = `INSERT INTO ordem_producao (data_inicio, data_final, quantidade_planejada, quantidade_produzida, status, id_usuario) VALUES (?, ?, ?, 0, 'Em andamento', ?)`;
        const values = [req.body.data_inicio, req.body.data_final, Number(req.body.quantidade_planejada), req.usuario.id_usuario];
        const [resultado] = await db.query(q, values);

        return res.status(201).json({ id_ordem: resultado.insertId });
    }
    catch (err) {
        console.error(err);
        return res.status(500).json({ mensagem: `Erro no servidor: ${err.message}` });
    }
});

app.put('/api/ordens/:id/encerrar', async (req, res) => {
    try {
        if (!Number.isFinite(Number(req.body.quantidade_produzida)) || Number(req.body.quantidade_produzida) <= 0) {
            return res.status(400).json({ mensagem: 'Informe uma quantidade válida!' });
        }

        const [ordens] = await db.query('SELECT * FROM ordem_producao WHERE id_ordem = ?', [req.params.id]);

        if (ordens.length === 0) {
            return res.status(404).json({ mensagem: 'Ordem não encontrada.' });
        }
        if (ordens[0].status === 'Concluida') {
            return res.status(400).json({ mensagem: 'Essa ordem já foi concluída.' });
        }

        const q = "UPDATE ordem_producao SET quantidade_produzida = ?, status = 'Concluida' WHERE id_ordem = ?";
        await db.query(q, [Number(req.body.quantidade_produzida), req.params.id]);

        return res.status(200).json({ ok: true });
    }
    catch (err) {
        console.error(err);
        return res.status(500).json({ mensagem: `Erro no servidor: ${err.message}` });
    }
});

const SQL_LOTES = `SELECT l.id_lote, l.codigo_lote, l.data_fabricacao, l.data_validade, l.quantidade_inicial, l.saldo_atual, l.status, l.id_ordem, p.id_produto, p.nome AS produto, p.unidade_medida, f.id_fornecedor, f.nome AS fornecedor FROM lote l JOIN produto p ON p.id_produto = l.id_produto JOIN fornecedor f ON f.id_fornecedor = l.id_fornecedor`;

app.get('/api/lotes', async (req, res) => {
    try {
        const q = SQL_LOTES + ' ORDER BY l.data_validade, l.id_lote';
        const hoje = new Date().toLocaleDateString('sv-SE');
        const [data] = await db.query(q);

        const lotes = data.map((l) => {
            l.quantidade_inicial = Number(l.quantidade_inicial);
            l.saldo_atual = Number(l.saldo_atual);
            l.status_exibido = l.status;
            if(l.status !== 'Reprovado' && l.status !== 'Inativo' && l.data_validade < hoje) {
                l.status_exibido = 'Vencido';
            }
            return l;
        });

        return res.status(200).json(lotes);
    }
    catch (err) {
        console.error(err);
        return res.status(500).json({ mensagem: `Erro no servidor: ${err.message}` });
    }
});

app.post('/api/lotes', async (req, res) => {
    if(!req.body.id_produto) {
        return res.status(400).json({ mensagem: 'Selecione o produto.' });
    }
    if(!req.body.id_ordem) {
        return res.status(400).json({ mensagem: 'Selecione a ordem de produção.' });
    }
    if(!req.body.id_fornecedor) {
        return res.status(400).json({ mensagem: 'Selecione o fornecedor.' });
    }
    if(!req.body.data_fabricacao) {
        return res.status(400).json({ mensagem: 'Informe a data de fabricação!' });
    }
    if(!Number.isFinite(Number(req.body.quantidade)) || Number(req.body.quantidade) <= 0) {
        return res.status(400).json({ mensagem: 'Informe uma quantidade válida!' });
    }
    if(req.body.data_fabricacao > new Date().toLocaleDateString('sv-SE')) {
        return res.status(400).json({ mensagem: 'A data de fabricação não pode ser no futuro.' });
    };

    const quantidade = Number(req.body.quantidade);
    let con;

    try {
        con = await db.getConnection();
        await con.beginTransaction();

        const [produtos] = await con.query('SELECT * FROM produto WHERE id_produto = ?', [req.body.id_produto]);

        if(produtos.length === 0) {
            await con.rollback();
            return res.status(400).json({ mensagem: 'Produto não encontrado.' });
        }

        const [ordens] = await con.query('SELECT * FROM ordem_producao WHERE id_ordem = ? FOR UPDATE',[req.body.id_ordem]);

        if(ordens.length === 0) {
            await con.rollback();
            return res.status(400).json({ mensagem: 'Ordem de produção não encontrada.' });
        }

        const [lotesOrdem] = await con.query('SELECT COALESCE(SUM(quantidade_inicial), 0) AS quantidade_total FROM lote WHERE id_ordem = ?',[req.body.id_ordem]);

        const quantidadeJaGerada = Number(lotesOrdem[0].quantidade_total);
        const quantidadeProduzida = Number(ordens[0].quantidade_produzida);

        if(quantidadeJaGerada + quantidade > quantidadeProduzida) {
            await con.rollback();
            return res.status(400).json({
            mensagem: `Quantidade excedida! Essa ordem produziu ${quantidadeProduzida} unidades e já possui ${quantidadeJaGerada} unidades distribuídas em lotes.`
        });
    }

        const dataValidade = new Date(req.body.data_fabricacao + 'T00:00:00');
        dataValidade.setDate(dataValidade.getDate() + produtos[0].validade_dias);
        const validade = dataValidade.toLocaleDateString('sv-SE');

        const [maior] = await con.query('SELECT IFNULL(MAX(id_lote), 0) + 1 AS proximo FROM lote');
        const codigo = `LT-${req.body.data_fabricacao.substring(0, 4)}-${String(maior[0].proximo).padStart(3, '0')}`;

        const q = `INSERT INTO lote (codigo_lote, data_fabricacao, data_validade, quantidade_inicial, saldo_atual, status, id_produto, id_ordem, id_fornecedor) VALUES (?, ?, ?, ?, ?, 'Disponivel', ?, ?, ?)`;
        const values = [codigo, req.body.data_fabricacao, validade, quantidade, quantidade, req.body.id_produto, req.body.id_ordem, req.body.id_fornecedor];
        const [resultado] = await con.query(q, values);

        const qMov = 'INSERT INTO movimentacao (tipo, quantidade, data_movimentacao, motivo, id_usuario, id_lote) VALUES (?, ?, NOW(), ?, ?, ?)';
        await con.query(qMov, ['Entrada', quantidade, `Lote gerado na ordem de produção ${req.body.id_ordem}`, req.usuario.id_usuario, resultado.insertId]);

        await con.commit();
        return res.status(201).json({ id_lote: resultado.insertId, codigo_lote: codigo, data_validade: validade });
    }
    catch (err) {
        if(con) {
            await con.rollback();
        }
        if(err.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ mensagem: 'Esse código de lote já existe!' });
        }
        console.error(err);
        return res.status(500).json({ mensagem: `Erro no servidor: ${err.message}` });
    }
    finally {
        if(con) {
            con.release();
        }
    }
});

app.put('/api/lotes/:id/status', exigirPerfil('Administrador', 'Supervisor'), async (req, res) => {
    const novo = req.body.status;
    const permitidos = ['Disponivel', 'Quarentena', 'Reprovado', 'Inativo'];

    if(!permitidos.includes(novo)) {
        return res.status(400).json({ mensagem: 'Status inválido.' });
    }

    let con;

    try {
        con = await db.getConnection();
        await con.beginTransaction();

        const [lotes] = await con.query('SELECT * FROM lote WHERE id_lote = ?', [req.params.id]);

        if (lotes.length === 0) {
            await con.rollback();
            return res.status(404).json({ mensagem: 'Lote não encontrado.' });
        }

        const lote = lotes[0];

        if(lote.status === novo) {
            await con.rollback();
            return res.status(400).json({ mensagem: 'O lote já está com esse status.' });
        }
        if(lote.status === 'Reprovado') {
            await con.rollback();
            return res.status(400).json({ mensagem: 'Lote reprovado não pode mudar de status.' });
        }
        if(novo === 'Disponivel' && lote.status !== 'Quarentena') {
            await con.rollback();
            return res.status(400).json({ mensagem: 'Só é possível liberar um lote que está em quarentena.' });
        };

        const [usos] = await con.query('SELECT COUNT(*) AS total FROM expedicao_item WHERE id_lote = ?', [req.params.id]);

        await con.query('UPDATE lote SET status = ? WHERE id_lote = ?', [novo, req.params.id]);
        const qMov = 'INSERT INTO movimentacao (tipo, quantidade, data_movimentacao, motivo, id_usuario, id_lote) VALUES (?, ?, NOW(), ?, ?, ?)';
        await con.query(qMov, ['Ajuste de status', 0, `Status alterado de ${lote.status} para ${novo}`, req.usuario.id_usuario, req.params.id]);

        await con.commit();

        return res.status(200).json({ ok: true, jaExpedido: usos[0].total > 0 });
    }
    catch (err) {
        if(con) {
            await con.rollback();
        }
        console.error(err);
        return res.status(500).json({ mensagem: `Erro no servidor: ${err.message}` });
    }
    finally {
        if(con) {
            con.release();
        }
    }
});

app.get('/api/lotes/:id/rastreio', async (req, res) => {
    try {
        const id = req.params.id;

        const q = `SELECT l.*, p.nome AS produto, p.unidade_medida, f.nome AS fornecedor, f.cidade AS cidade_fornecedor, o.data_inicio, o.data_final, o.status AS status_ordem, o.quantidade_produzida, u.nome AS responsavel_ordem FROM lote l JOIN produto p ON p.id_produto = l.id_produto JOIN fornecedor f ON f.id_fornecedor = l.id_fornecedor JOIN ordem_producao o ON o.id_ordem = l.id_ordem JOIN usuario u ON u.id_usuario = o.id_usuario WHERE l.id_lote = ?`;
        const [lotes] = await db.query(q, [id]);

        if(lotes.length === 0) {
            return res.status(404).json({ mensagem: 'Lote não encontrado.' });
        }
        const lote = lotes[0];
        lote.status_exibido = lote.status;
        if (lote.status !== 'Reprovado' && lote.status !== 'Inativo' && lote.data_validade < new Date().toLocaleDateString('sv-SE')) {
            lote.status_exibido = 'Vencido';
        }

        const qExpedicoes = `SELECT e.id_expedicao, e.data_expedicao, e.status, c.nome AS cliente, c.cidade, ei.quantidade FROM expedicao_item ei JOIN expedicao e ON e.id_expedicao = ei.id_expedicao JOIN cliente c ON c.id_cliente = e.id_cliente WHERE ei.id_lote = ? ORDER BY e.data_expedicao`;
        const [expedicoes] = await db.query(qExpedicoes, [id]);

        const qMov = `SELECT m.tipo, m.quantidade, m.data_movimentacao, m.motivo, u.nome AS usuario FROM movimentacao m JOIN usuario u ON u.id_usuario = m.id_usuario WHERE m.id_lote = ? ORDER BY m.data_movimentacao`;
        const [movimentacoes] = await db.query(qMov, [id]);

        const qAnalises = `SELECT a.data_analise, a.tipo_analise, a.resultado, a.observacao, u.nome AS usuario FROM analise_qualidade a JOIN usuario u ON u.id_usuario = a.id_usuario WHERE a.id_lote = ? ORDER BY a.data_analise`;
        const [analises] = await db.query(qAnalises, [id]);

        return res.status(200).json({ lote: lote, expedicoes: expedicoes, movimentacoes: movimentacoes, analises: analises });
    }
    catch (err) {
        console.error(err);
        return res.status(500).json({ mensagem: `Erro no servidor: ${err.message}` });
    }
});

app.get('/api/analises', exigirPerfil('Administrador', 'Supervisor'), async (req, res) => {
    try {
        const q = `SELECT a.id_analise, a.data_analise, a.tipo_analise, a.resultado, a.observacao, l.codigo_lote, u.nome AS usuario FROM analise_qualidade a JOIN lote l ON l.id_lote = a.id_lote JOIN usuario u ON u.id_usuario = a.id_usuario ORDER BY a.data_analise DESC`;
        const [data] = await db.query(q);

        return res.status(200).json(data);
    }
    catch (err) {
        console.error(err);
        return res.status(500).json({ mensagem: `Erro no servidor: ${err.message}` });
    }
});

app.post('/api/analises', exigirPerfil('Administrador', 'Supervisor'), async (req, res) => {
    if(!req.body.id_lote) {
        return res.status(400).json({ mensagem: 'Selecione o lote.' });
    }
    if(!req.body.tipo_analise?.trim()) {
        return res.status(400).json({ mensagem: 'Informe o tipo de análise!' });
    }
    if(!['Aprovado', 'Reprovado', 'Quarentena'].includes(req.body.resultado)) {
        return res.status(400).json({ mensagem: 'Informe um resultado válido!' });
    }

    let con;

    try {
        con = await db.getConnection();
        await con.beginTransaction();

        const [lotes] = await con.query('SELECT * FROM lote WHERE id_lote = ?', [req.body.id_lote]);

        if(lotes.length === 0) {
            await con.rollback();
            return res.status(404).json({ mensagem: 'Lote não encontrado.' });
        }

        const lote = lotes[0];

        if(lote.status === 'Reprovado') {
            await con.rollback();
            return res.status(400).json({ mensagem: 'Não é possível registrar uma análise para um lote reprovado.' });
        }

        const q = `INSERT INTO analise_qualidade (data_analise, tipo_analise, resultado, observacao, id_lote, id_usuario) VALUES (NOW(), ?, ?, ?, ?, ?)`;
        const values = [req.body.tipo_analise, req.body.resultado, req.body.observacao || null, req.body.id_lote, req.usuario.id_usuario];
        await con.query(q, values);

        if(req.body.resultado === 'Quarentena' && lote.status !== 'Quarentena') {
            await con.query("UPDATE lote SET status = 'Quarentena' WHERE id_lote = ?",[req.body.id_lote]);
            const qMov = 'INSERT INTO movimentacao (tipo, quantidade, data_movimentacao, motivo, id_usuario, id_lote) VALUES (?, ?, NOW(), ?, ?, ?)';
            await con.query(qMov, ['Ajuste de status', 0, `Colocado em quarentena na análise: ${req.body.tipo_analise}`, req.usuario.id_usuario, req.body.id_lote]);
            await con.commit();
            return res.status(201).json({ok: true, loteEmQuarentena: true});
        }

        if(req.body.resultado !== 'Reprovado') {
            await con.commit();
            return res.status(201).json({ok: true, loteReprovado: false, jaExpedido: false});
        }

        await con.query("UPDATE lote SET status = 'Reprovado' WHERE id_lote = ?", [req.body.id_lote]);
        const qMov = 'INSERT INTO movimentacao (tipo, quantidade, data_movimentacao, motivo, id_usuario, id_lote) VALUES (?, ?, NOW(), ?, ?, ?)';
        await con.query(qMov, ['Ajuste de status', 0, `Reprovado na análise: ${req.body.tipo_analise}`, req.usuario.id_usuario, req.body.id_lote]);
        const [usos] = await con.query('SELECT COUNT(*) AS total FROM expedicao_item WHERE id_lote = ?', [req.body.id_lote]);
        await con.commit();
        return res.status(201).json({ok: true, loteReprovado: true, jaExpedido: usos[0].total > 0});
    }
    catch (err) {
        if(con) {
            await con.rollback();
        }

        console.error(err);
        return res.status(500).json({mensagem: `Erro no servidor: ${err.message}`});
    }
    finally {
        if(con) {
            con.release();
        }
    }
});

app.get('/api/expedicoes', exigirPerfil('Administrador', 'Supervisor', 'Operador'), async (req, res) => {
    try {
        const q = `SELECT e.id_expedicao, e.data_expedicao, e.status, c.nome AS cliente, u.nome AS usuario FROM expedicao e JOIN cliente c ON c.id_cliente = e.id_cliente JOIN usuario u ON u.id_usuario = e.id_usuario ORDER BY e.id_expedicao DESC`;
        const [expedicoes] = await db.query(q);

        const qItens = `SELECT ei.id_expedicao, ei.quantidade, l.id_lote, l.codigo_lote FROM expedicao_item ei JOIN lote l ON l.id_lote = ei.id_lote ORDER BY ei.id_expedicao DESC, l.codigo_lote ASC`;
        const [itens] = await db.query(qItens);

        expedicoes.forEach((expedicao) => {
            expedicao.itens = itens.filter((item) => item.id_expedicao === expedicao.id_expedicao);
        });

        return res.status(200).json(expedicoes);
    }
    catch (err) {
        console.error(err);
        return res.status(500).json({ mensagem: `Erro no servidor: ${err.message}` });
    }
});

app.post('/api/expedicoes', exigirPerfil('Administrador', 'Supervisor', 'Operador'), async (req, res) => {
    if(!req.body.id_cliente) {
        return res.status(400).json({ mensagem: 'Selecione o cliente.' });
    }
    if(!Array.isArray(req.body.itens) || req.body.itens.length === 0) {
        return res.status(400).json({ mensagem: 'Adicione ao menos um lote.' });
    }

    let con;

    try {
        con = await db.getConnection();
        await con.beginTransaction();

        const q = "INSERT INTO expedicao (data_expedicao, status, id_cliente, id_usuario) VALUES (NOW(), 'Concluida', ?, ?)";
        const [resultado] = await con.query(q, [req.body.id_cliente, req.usuario.id_usuario]);
        const idExpedicao = resultado.insertId;

        for (const item of req.body.itens) {
            const quantidade = Number(item.quantidade);

            if(!Number.isFinite(quantidade) || quantidade <= 0) {
                await con.rollback();
                return res.status(400).json({ mensagem: 'Quantidade inválida.' });
            }

            const [lotes] = await con.query('SELECT * FROM lote WHERE id_lote = ? FOR UPDATE', [item.id_lote]);

            if(lotes.length === 0) {
                await con.rollback();
                return res.status(404).json({ mensagem: 'Lote não encontrado.' });
            }

            const lote = lotes[0];

            let statusLote = lote.status;
            if(lote.status !== 'Reprovado' && lote.status !== 'Inativo' && lote.data_validade < new Date().toLocaleDateString('sv-SE')) {
                statusLote = 'Vencido';
            }

            if(statusLote !== 'Disponivel') {
                await con.rollback();
                return res.status(400).json({ mensagem: `O lote ${lote.codigo_lote} está com status "${statusLote}" e não pode ser expedido.` });
            }
            if(quantidade > Number(lote.saldo_atual)) {
                await con.rollback();
                return res.status(400).json({ mensagem: `Quantidade acima do saldo do lote ${lote.codigo_lote} (saldo: ${Number(lote.saldo_atual)}).` });
            }

            await con.query('INSERT INTO expedicao_item (id_expedicao, id_lote, quantidade) VALUES (?, ?, ?)', [idExpedicao, lote.id_lote, quantidade]);
            await con.query('UPDATE lote SET saldo_atual = saldo_atual - ? WHERE id_lote = ?', [quantidade, lote.id_lote]);
            const qMov = 'INSERT INTO movimentacao (tipo, quantidade, data_movimentacao, motivo, id_usuario, id_lote) VALUES (?, ?, NOW(), ?, ?, ?)';
            await con.query(qMov, ['Saida', quantidade, `Expedição ${idExpedicao}`, req.usuario.id_usuario, lote.id_lote]);
        }

        await con.commit();
        return res.status(201).json({ id_expedicao: idExpedicao });
    }
    catch (err) {
        if(con) {
            await con.rollback();
        }
        console.error(err);
        return res.status(500).json({ mensagem: `Erro no servidor: ${err.message}` });
    }
    finally {
        if(con) {
            con.release();
        }
    }
});

app.use('/api', (req, res) => {
    return res.status(404).json({ mensagem: 'Rota não encontrada.' });
});

app.use(express.static(path.join(__dirname, '..', 'frontend')));

const PORT = 3000;
app.listen(PORT, 'localhost', () => {
    console.log(`Servidor rodando na porta ${PORT}`);
    console.log(`Abra o sistema em http://localhost:${PORT}`);
});
