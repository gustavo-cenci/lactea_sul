let chaveLogin = '';
let usuario = null;

let produtos = [];
let fornecedores = [];
let clientes = [];
let lotes = [];
let ordens = [];

let expedicaoAtual = [];
let usuarios = [];
let rastreio = null;
let abaRastreio = 'f';
let telaAtual = '';

const telas = [
    ['estoque', 'Estoque'],
    ['producao', 'Produção'],
    ['qualidade', 'Qualidade'],
    ['expedicao', 'Expedição'],
    ['rastreio', 'Rastreio'],
    ['cadastros', 'Cadastros']
];

const permissoes = {
    Administrador: ['estoque', 'producao', 'qualidade', 'expedicao', 'rastreio', 'cadastros'],
    Supervisor: ['estoque', 'producao', 'qualidade', 'expedicao', 'rastreio'],
    Operador: ['estoque', 'producao', 'expedicao', 'rastreio']
};

function limparTexto(texto) {
    if (texto === null || texto === undefined) {
        return '';
    }
    let resultado = String(texto);
    resultado = resultado.split('&').join('&amp;');
    resultado = resultado.split('<').join('&lt;');
    resultado = resultado.split('>').join('&gt;');
    resultado = resultado.split('"').join('&quot;');
    return resultado;
}

let timerMensagem;

function mostrarMensagem(texto) {
    const caixa = document.getElementById('toast');
    caixa.textContent = texto;
    caixa.classList.add('ativo');
    clearTimeout(timerMensagem);
    timerMensagem = setTimeout(() => {
        caixa.classList.remove('ativo');
    }, 4500);
}

async function chamarServidor(metodo, caminho, corpo) {
    const opcoes = { method: metodo, headers: { 'Content-Type': 'application/json' } };
    if(chaveLogin !== '') {
        opcoes.headers.Authorization = `Bearer ${chaveLogin}`;
    }
    if(corpo) {
        opcoes.body = JSON.stringify(corpo);
    }

    let resposta;
    try {
        resposta = await fetch(`/api${caminho}`, opcoes);
    } catch (erro) {
        throw new Error('Não foi possível falar com o servidor. Ele está ligado? (npm start)');
    }
    let dados = {};
    try {
        dados = await resposta.json();
    } catch (erro) {
        dados = {};
    }
    if(resposta.status === 401 && caminho !== '/login') {
        sair();
        throw new Error(dados.mensagem || 'Sessão expirada. Faça login novamente.');
    }
    if (!resposta.ok) {
        throw new Error(dados.mensagem || `Erro ${resposta.status}`);
    }
    return dados;
}

function etiquetaStatus(status) {
    if(status === 'Disponivel') {
        return '<span class="etiqueta disponivel">Disponível</span>';
    }
    if(status === 'Reprovado') {
        return '<span class="etiqueta reprovado">Reprovado</span>';
    }
    if(status === 'Vencido') {
        return '<span class="etiqueta vencido">Vencido</span>';
    }
    if(status === 'Quarentena') {
        return '<span class="etiqueta atencao">Quarentena</span>';
    }
    if(status === 'Em producao') {
        return '<span class="etiqueta producao">Em produção</span>';
    }
    if(status === 'Inativo') {
        return '<span class="etiqueta inativo">Inativo</span>';
    }
    return `<span class="etiqueta">${limparTexto(status)}</span>`;
}

function criarTabela(cabecalhos, linhas, textoVazio) {
    if (linhas.length === 0) {
        return `<p class="vazio">${textoVazio}</p>`;
    }
    let html = '<table><thead><tr>';
    for (let i = 0; i < cabecalhos.length; i++) {
        html += `<th>${cabecalhos[i]}</th>`;
    }
    html += '</tr></thead><tbody>';
    for (let j = 0; j < linhas.length; j++) {
        html += '<tr>';
        for (let k = 0; k < linhas[j].length; k++) {
            html += `<td>${linhas[j][k]}</td>`;
        }
        html += '</tr>';
    }
    return `${html}</tbody></table>`;
}

const linhasPorVez = 10;
let linhasMostradas = {};

function tabelaComPaginas(chave, cabecalhos, linhas, textoVazio, funcaoRecarregar) {
    if (!linhasMostradas[chave]) {
        linhasMostradas[chave] = linhasPorVez;
    }
    let html = criarTabela(cabecalhos, linhas.slice(0, linhasMostradas[chave]), textoVazio);
    if (linhas.length > linhasMostradas[chave]) {
        html += `<p style="margin-top:10px"><button class="botao pequeno" type="button" onclick="mostrarMais('${chave}', '${funcaoRecarregar}')">` + `Mostrar mais (${linhas.length - linhasMostradas[chave]} restantes)</button></p>`;
    } else if (linhas.length > linhasPorVez) {
        html += `<p class="nota" style="margin-top:10px">Mostrando todas as ${linhas.length} linhas.</p>`;
    }
    return html;
}

function mostrarMais(chave, nomeFuncao) {
    linhasMostradas[chave] = (linhasMostradas[chave] || linhasPorVez) + linhasPorVez;
    if(nomeFuncao === 'mostrarEstoque') {
        mostrarEstoque();
    }
    if(nomeFuncao === 'mostrarQualidade') {
        mostrarQualidade();
    }
    if(nomeFuncao === 'mostrarExpedicao') {
        mostrarExpedicao();
    }
}

function filtrarLista(chave, funcaoRecarregar) {
    linhasMostradas[chave] = linhasPorVez;
    funcaoRecarregar();
}

function linkRastreio(codigo) {
    const codigoSeguro = encodeURIComponent(String(codigo || ''));
    return `<a href="#" onclick="irParaRastreio(decodeURIComponent('${codigoSeguro}')); return false;">${limparTexto(codigo)}</a>`;
}

function preencherLista(id, opcoes, primeiraOpcao) {
    const select = document.getElementById(id);
    const anterior = select.value;
    let html = '';

    if (primeiraOpcao) {
        html += `<option value="">${limparTexto(primeiraOpcao)}</option>`;
    }
    for (let i = 0; i < opcoes.length; i++) {
        html += `<option value="${limparTexto(opcoes[i][0])}">${limparTexto(opcoes[i][1])}</option>`;
    }
    select.innerHTML = html;
    select.value = anterior;

    if(select.value === '' && !primeiraOpcao && opcoes.length > 0) {
        select.value = opcoes[0][0];
    }
}

function desenharQR(canvas, texto) {
    const qr = new gerarQRCode(-1, gerarQRCode.nivelM);
    qr.addData(String(texto));
    qr.make();
    const quantidade = qr.getModuleCount();
    const margem = 2;
    const tamanho = Math.floor(canvas.width / (quantidade + margem * 2));
    const desenho = canvas.getContext('2d');
    desenho.fillStyle = '#ffffff';
    desenho.fillRect(0, 0, canvas.width, canvas.height);
    desenho.fillStyle = '#000000';
    const inicio = Math.floor((canvas.width - quantidade * tamanho) / 2);
    for (let linha = 0; linha < quantidade; linha++) {
        for (let coluna = 0; coluna < quantidade; coluna++) {
            if (qr.isDark(linha, coluna)) {
                desenho.fillRect(inicio + coluna * tamanho, inicio + linha * tamanho, tamanho, tamanho);
            }
        }
    }
}

async function carregarProdutos() {
    produtos = await chamarServidor('GET', '/produtos');
}
async function carregarFornecedores() {
    fornecedores = await chamarServidor('GET', '/fornecedores');
}
async function carregarClientes() {
    clientes = await chamarServidor('GET', '/clientes');
}
async function carregarLotes() {
    lotes = await chamarServidor('GET', '/lotes');
}
async function carregarOrdens() {
    ordens = await chamarServidor('GET', '/ordens');
}

async function entrar(e) {
    e.preventDefault();
    const email = document.getElementById('login-email').value.trim();
    const senha = document.getElementById('login-senha').value;
    if (!email || !senha.trim()) {
        alert('Informe o e-mail e a senha!');
        return;
    }

    try {
        const dados = await chamarServidor('POST', '/login', { email, senha });
        chaveLogin = dados.token;
        usuario = dados.usuario;

        localStorage.setItem('chaveLogin', chaveLogin);
        localStorage.setItem('usuario', JSON.stringify(usuario));
    } 
    catch(erro) {
        alert(erro.message);
        return;
    }
    document.getElementById('login').hidden = true;
    document.getElementById('app').hidden = false;
    document.getElementById('usuario-logado').textContent = `${usuario.nome} · ${usuario.perfil}`;
    montarMenu();
    if (location.hash.includes('lote=') && telasPermitidas().includes('rastreio')) {
        const codigoDoQR = decodeURIComponent(location.hash.split('lote=')[1]).toUpperCase();
        location.hash = '';
        irParaRastreio(codigoDoQR);
        return;
    }
    irPara(permissoes[usuario.perfil][0]);
}

function sair() {
    chaveLogin = '';
    usuario = null;
    expedicaoAtual = [];
    rastreio = null;

    localStorage.removeItem('chaveLogin');
    localStorage.removeItem('usuario');

    document.getElementById('app').hidden = true;
    document.getElementById('login').hidden = false;
    document.getElementById('login-senha').value = '';
}

function telasPermitidas() {
    return permissoes[usuario.perfil] || [];
}

function montarMenu() {
    const permitidas = telasPermitidas();
    let html = '';
    for (let i = 0; i < telas.length; i++) {
        if(permitidas.includes(telas[i][0])) {
            html += `<a href="#" id="menu-${telas[i][0]}" onclick="irPara('${telas[i][0]}'); return false;">${telas[i][1]}</a>`;
        }
    }
    document.getElementById('menu').innerHTML = html;
}

async function irPara(nome) {
    if (!telasPermitidas().includes(nome)) {
        return;
    }
    localStorage.setItem('ultimaTela', nome);
    pararCamera();
    linhasMostradas = {};

    for (let i = 0; i < telas.length; i++) {
        const nomeTela = telas[i][0];
        document.getElementById(`view-${nomeTela}`).hidden = nomeTela !== nome;
        const link = document.getElementById(`menu-${nomeTela}`);
        if (link) {
            if (nomeTela === nome) {
                link.setAttribute('aria-current', 'page');
            } else {
                link.removeAttribute('aria-current');
            }
        }
    }
    telaAtual = nome;
    window.scrollTo(0, 0);

    try {
        if(nome === 'estoque') {
            await mostrarEstoque();
        }
        if(nome === 'producao') {
            await mostrarProducao();
        }
        if(nome === 'qualidade') {
            await mostrarQualidade();
        }
        if(nome === 'expedicao') {
            await mostrarExpedicao();
        }
        if(nome === 'rastreio') {
            await mostrarRastreio();
        }
        if(nome === 'cadastros') {
            await mostrarCadastros();
        }
    } 
    catch (erro) {
        mostrarMensagem(erro.message);
    }
}

async function irParaRastreio(codigo) {
    document.getElementById('rastreio-lote').value = codigo;
    abaRastreio = 'f';
    await irPara('rastreio');
    await buscarRastreio();
}

function trocarAba(grupo, nomes, escolhida) {
    for (let i = 0; i < nomes.length; i++) {
        document.getElementById(`${grupo}-${nomes[i]}`).hidden = nomes[i] !== escolhida;
        document.getElementById(`aba-${grupo}-${nomes[i]}`).setAttribute('aria-selected', nomes[i] === escolhida);
    }
}

async function mostrarEstoque(e) {
    if (e) {
        e.preventDefault();
        linhasMostradas['estoque'] = linhasPorVez;
    }
    await carregarLotes();
    await carregarProdutos();

    const opcoes = [];
    for (let j = 0; j < produtos.length; j++) {
        opcoes.push([produtos[j].id_produto, produtos[j].nome]);
    }
    preencherLista('estoque-produto', opcoes, 'Todos');

    let vencidos = 0,
        vencendo = 0,
        quarentena = 0;
    for (let j = 0; j < lotes.length; j++) {
        const lote = lotes[j];
        if (lote.saldo_atual > 0 && lote.status_exibido === 'Vencido') {
            vencidos++;
        }
        if (lote.saldo_atual > 0 && lote.status_exibido === 'Disponivel' && Math.round((new Date(lote.data_validade.substring(0, 10) + 'T00:00:00') - new Date(new Date().toLocaleDateString('sv-SE') + 'T00:00:00')) / 86400000) <= 7) {
            vencendo++;
        }
        if (lote.status_exibido === 'Quarentena') {
            quarentena++;
        }
    }
    let avisos = '';

    if (vencidos > 0) {
        avisos += `<div class="aviso perigo"><b>${vencidos} lote(s) vencido(s) com saldo.</b> Não podem ser expedidos.</div>`;
    }
    if (vencendo > 0) {
        avisos += `<div class="aviso"><b>${vencendo} lote(s) vencem em até 7 dias.</b> Priorize a expedição deles.</div>`;
    }
    if (quarentena > 0) {
        avisos += `<div class="aviso"><b>${quarentena} lote(s) em quarentena</b> aguardando a Qualidade.</div>`;
    }
    document.getElementById('estoque-avisos').innerHTML = avisos;

    const produtoFiltro = document.getElementById('estoque-produto').value;
    const codigoFiltro = document.getElementById('estoque-codigo').value.trim().toUpperCase();
    const statusFiltro = document.getElementById('estoque-status').value;
    const validadeAte = document.getElementById('estoque-validade').value;
    const linhas = [];

    for (let i = 0; i < lotes.length; i++) {
        const lote = lotes[i];
        if (produtoFiltro !== '' && lote.id_produto != produtoFiltro) {
            continue;
        }
        if (codigoFiltro !== '' && !lote.codigo_lote.includes(codigoFiltro)) {
            continue;
        }
        if (statusFiltro !== '' && lote.status_exibido !== statusFiltro) {
            continue;
        }
        if (validadeAte !== '' && lote.data_validade.substring(0, 10) > validadeAte) {
            continue;
        }

        let alerta = '—';
        const dias = Math.round((new Date(lote.data_validade.substring(0, 10) + 'T00:00:00') - new Date(new Date().toLocaleDateString('sv-SE') + 'T00:00:00')) / 86400000);
        if (lote.saldo_atual > 0 && lote.status_exibido === 'Vencido') {
            alerta = `<span class="etiqueta vencido">Vencido há ${Math.abs(dias)} d</span>`;
        } else if (lote.saldo_atual > 0 && lote.status_exibido === 'Disponivel' && dias >= 0 && dias <= 7) {
            alerta = `<span class="etiqueta vencendo">${dias === 0 ? 'Vence hoje' : `Vence em ${dias} d`}</span>`;
        }
        linhas.push([
            linkRastreio(lote.codigo_lote),
            limparTexto(lote.produto),
            limparTexto(lote.fornecedor),
            new Date(lote.data_fabricacao.substring(0, 10) + 'T00:00:00').toLocaleDateString('pt-BR'),
            new Date(lote.data_validade.substring(0, 10) + 'T00:00:00').toLocaleDateString('pt-BR'),
            `${Number(lote.saldo_atual).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} ${limparTexto(lote.unidade_medida)}`,
            etiquetaStatus(lote.status_exibido),
            alerta
        ]);
    }
    document.getElementById('estoque-tabela').innerHTML = tabelaComPaginas('estoque', ['Lote', 'Produto', 'Fornecedor', 'Fabricação', 'Validade', 'Saldo', 'Status', 'Alerta'], linhas, 'Nenhum lote encontrado.', 'mostrarEstoque');
}

function limparFiltrosEstoque() {
    document.getElementById('estoque-produto').value = '';
    document.getElementById('estoque-codigo').value = '';
    document.getElementById('estoque-status').value = '';
    document.getElementById('estoque-validade').value = '';
    linhasMostradas['estoque'] = linhasPorVez;
    mostrarEstoque();
}

async function mostrarProducao() {
    await carregarOrdens();
    await carregarProdutos();
    await carregarFornecedores();

    if(document.getElementById('ordem-inicio').value === '') {
        document.getElementById('ordem-inicio').value = new Date().toLocaleDateString('sv-SE');
    }
    if(document.getElementById('ordem-fim').value === '') {
        document.getElementById('ordem-fim').value = new Date().toLocaleDateString('sv-SE');
    }
    if(document.getElementById('lote-fabricacao').value === '') {
        document.getElementById('lote-fabricacao').value = new Date().toLocaleDateString('sv-SE');
    }

    let i;
    const emAndamento = [],
        todas = [],
        produtosAtivos = [],
        listaFornecedores = [];
    for (i = 0; i < ordens.length; i++) {
        todas.push([ordens[i].id_ordem, `Ordem ${ordens[i].id_ordem} — ${String(ordens[i].status).replace('Disponivel', 'Disponível').replace('Em producao', 'Em produção').replace('Concluida', 'Concluída')}`]);
        if (ordens[i].status !== 'Concluida') {
            emAndamento.push([ordens[i].id_ordem, `Ordem ${ordens[i].id_ordem} (planejada ${Number(ordens[i].quantidade_planejada).toLocaleString('pt-BR', { maximumFractionDigits: 2 })})`]);
        }
    }
    for (i = 0; i < produtos.length; i++) {
        if (produtos[i].status === 'Ativo') {
            produtosAtivos.push([produtos[i].id_produto, produtos[i].nome]);
        }
    }
    for (i = 0; i < fornecedores.length; i++) {
        listaFornecedores.push([fornecedores[i].id_fornecedor, fornecedores[i].nome]);
    }
    preencherLista('encerrar-ordem', emAndamento, '');
    preencherLista('lote-ordem', todas);
    preencherLista('lote-produto', produtosAtivos);
    preencherLista('lote-fornecedor', listaFornecedores);
    mostrarValidadeCalculada();

    const linhas = [];
    for (i = 0; i < ordens.length; i++) {
        const ordem = ordens[i];
        linhas.push([
            `Ordem ${ordem.id_ordem}`,
            new Date(ordem.data_inicio.substring(0, 10) + 'T00:00:00').toLocaleDateString('pt-BR'),
            new Date(ordem.data_final.substring(0, 10) + 'T00:00:00').toLocaleDateString('pt-BR'),
            Number(ordem.quantidade_planejada).toLocaleString('pt-BR', { maximumFractionDigits: 2 }),
            Number(ordem.quantidade_produzida).toLocaleString('pt-BR', { maximumFractionDigits: 2 }),
            statusOrdem(ordem.status),
            limparTexto(ordem.responsavel)
        ]);
    }
    document.getElementById('ordens-lista').innerHTML = criarTabela(['Ordem', 'Início', 'Final', 'Planejada', 'Produzida', 'Status', 'Responsável'], linhas, 'Nenhuma ordem cadastrada.');
}

function statusOrdem(status) {
    if (status === 'Concluida') {
        return '<span class="etiqueta disponivel">Concluída</span>';
    }
    return `<span class="etiqueta producao">${limparTexto(String(status).replace('Disponivel', 'Disponível').replace('Em producao', 'Em produção').replace('Concluida', 'Concluída'))}</span>`;
}

function mostrarValidadeCalculada() {
    const produto = produtos.find((produto) => produto.id_produto == document.getElementById('lote-produto').value);
    const fab = document.getElementById('lote-fabricacao').value;
    if (produto && fab !== '') {
        const validade = new Date(fab + 'T00:00:00');
        validade.setDate(validade.getDate() + Number(produto.validade_dias));
        document.getElementById('lote-validade').value = validade.toLocaleDateString('pt-BR');
    } else {
        document.getElementById('lote-validade').value = '';
    }
}

async function criarOrdem(e) {
    e.preventDefault();
    const inicio = document.getElementById('ordem-inicio').value;
    const fim = document.getElementById('ordem-fim').value;
    const quantidade = Number(document.getElementById('ordem-quantidade').value);
    if (!inicio || !fim) {
        alert('Todos os campos são obrigatórios!');
        return;
    }
    if (!Number.isFinite(quantidade) || quantidade <= 0) {
        alert('Informe uma quantidade válida!');
        return;
    }
    if (fim < inicio) {
        alert('A data final não pode ser antes da data de início!');
        return;
    }
    try {
        await chamarServidor('POST', '/ordens', {
            data_inicio: document.getElementById('ordem-inicio').value,
            data_final: document.getElementById('ordem-fim').value,
            quantidade_planejada: document.getElementById('ordem-quantidade').value
        });
        document.getElementById('ordem-quantidade').value = '';
        mostrarMensagem('Ordem de produção aberta.');
        await mostrarProducao();
    } catch (ex) {
        alert(ex.message);
    }
}

async function encerrarOrdem(e) {
    e.preventDefault();
    const quantidade = Number(document.getElementById('encerrar-quantidade').value);
    if (document.getElementById('encerrar-ordem').value === '') {
        alert('Não há ordem em andamento para encerrar!');
        return;
    }
    if (!Number.isFinite(quantidade) || quantidade <= 0) {
        alert('Informe uma quantidade válida!');
        return;
    }
    const id = document.getElementById('encerrar-ordem').value;
    try {
        await chamarServidor('PUT', `/ordens/${id}/encerrar`, { quantidade_produzida: document.getElementById('encerrar-quantidade').value });
        document.getElementById('encerrar-quantidade').value = '';
        mostrarMensagem('Ordem encerrada.');
        await mostrarProducao();
    } catch (ex) {
        alert(ex.message);
    }
}

async function gerarLote(e) {
    e.preventDefault();
    const quantidade = Number(document.getElementById('lote-quantidade').value);
    if (!document.getElementById('lote-ordem').value || !document.getElementById('lote-produto').value || !document.getElementById('lote-fornecedor').value || !document.getElementById('lote-fabricacao').value) {
        alert('Todos os campos são obrigatórios!');
        return;
    }
    if (!Number.isFinite(quantidade) || quantidade <= 0) {
        alert('Informe uma quantidade válida!');
        return;
    }
    if (document.getElementById('lote-fabricacao').value > new Date().toLocaleDateString('sv-SE')) {
        alert('A data de fabricação não pode ser no futuro!');
        return;
    }
    try {
        const dados = await chamarServidor('POST', '/lotes', {
            id_ordem: document.getElementById('lote-ordem').value,
            id_produto: document.getElementById('lote-produto').value,
            id_fornecedor: document.getElementById('lote-fornecedor').value,
            quantidade: document.getElementById('lote-quantidade').value,
            data_fabricacao: document.getElementById('lote-fabricacao').value
        });
        document.getElementById('lote-resultado').hidden = false;
        document.getElementById('lote-codigo').textContent = `Lote ${dados.codigo_lote} (validade ${new Date(dados.data_validade.substring(0, 10) + 'T00:00:00').toLocaleDateString('pt-BR')})`;
        desenharQR(document.getElementById('lote-qrcode'), `${location.href.split('#')[0]}#lote=${encodeURIComponent(dados.codigo_lote)}`);
        document.getElementById('lote-quantidade').value = '';
        mostrarMensagem(`Lote ${dados.codigo_lote} gerado.`);
    } catch (ex) {
        alert(ex.message);
    }
}

async function mostrarQualidade() {
    await carregarLotes();
    const opcoes = [];
    for (let i = 0; i < lotes.length; i++) {
        opcoes.push([lotes[i].id_lote, `${lotes[i].codigo_lote} · ${lotes[i].produto} · ${String(lotes[i].status_exibido).replace('Disponivel', 'Disponível').replace('Em producao', 'Em produção').replace('Concluida', 'Concluída')}`]);
    }
    preencherLista('analise-lote', opcoes);

    const quarentena = [];
    for (i = 0; i < lotes.length; i++) {
        const loteQuarentena = lotes[i];
        if (loteQuarentena.status === 'Quarentena') {
            quarentena.push([
                linkRastreio(loteQuarentena.codigo_lote),
                limparTexto(loteQuarentena.produto),
                new Date(loteQuarentena.data_validade.substring(0, 10) + 'T00:00:00').toLocaleDateString('pt-BR'),
                limparTexto(loteQuarentena.saldo_atual),
                `<button class="botao pequeno" type="button" onclick="mudarStatusLote(${loteQuarentena.id_lote}, 'Disponivel')">Liberar</button> ` + `<button class="botao pequeno" type="button" onclick="mudarStatusLote(${loteQuarentena.id_lote}, 'Reprovado')">Reprovar</button>`
            ]);
        }
    }
    document.getElementById('quarentena-lista').innerHTML = criarTabela(['Lote', 'Produto', 'Validade', 'Saldo', 'Ações'], quarentena, 'Nenhum lote em quarentena.');

    const analises = await chamarServidor('GET', '/analises');
    const filtroLote = document.getElementById('filtro-analise-lote').value.trim().toUpperCase();
    const filtroRes = document.getElementById('filtro-analise-resultado').value;
    const linhas = [];
    for (i = 0; i < analises.length; i++) {
        const analise = analises[i];
        if (filtroLote !== '' && !String(analise.codigo_lote).toUpperCase().includes(filtroLote)) {
            continue;
        }
        if (filtroRes !== '' && analise.resultado !== filtroRes) {
            continue;
        }
        linhas.push([
            new Date(analise.data_analise.substring(0, 10) + 'T00:00:00').toLocaleDateString('pt-BR') + ' ' + analise.data_analise.substring(11, 16),
            linkRastreio(analise.codigo_lote),
            limparTexto(analise.tipo_analise),
            limparTexto(analise.resultado),
            limparTexto(analise.observacao),
            limparTexto(analise.usuario)
        ]);
    }
    document.getElementById('analises-lista').innerHTML = tabelaComPaginas('analises', ['Data', 'Lote', 'Tipo', 'Resultado', 'Observação', 'Usuário'], linhas, 'Nenhuma análise encontrada.', 'mostrarQualidade');
}

function mudarStatusLote(idLote, novoStatus) {
    const lote = lotes.find((lote) => lote.id_lote == idLote);
    if(novoStatus === 'Disponivel') {
        if(!confirm(`Liberar o lote ${lote.codigo_lote} para uso e expedição?`)) {
            return;
        }
    } 
    else{
        if(!confirm(`Reprovar o lote ${lote.codigo_lote}? Depois de reprovado ele não pode mais ser usado.`)) {
            return;
        }
    }
    trocarStatusDoLote(idLote, novoStatus);
}

async function trocarStatusDoLote(idLote, novoStatus) {
    const lote = lotes.find((lote) => lote.id_lote == idLote);
    try {
        const dados = await chamarServidor('PUT', `/lotes/${idLote}/status`, { status: novoStatus });
        if (novoStatus === 'Reprovado' && dados.jaExpedido) {
            mostrarMensagem('Lote reprovado e já expedido: veja os clientes afetados.');
            await irParaRastreio(lote.codigo_lote);
            return;
        }
        mostrarMensagem(novoStatus === 'Disponivel' ? 'Lote liberado.' : 'Lote reprovado.');
        await mostrarQualidade();
    } catch (ex) {
        mostrarMensagem(ex.message);
    }
}

async function registrarAnalise(e) {
    e.preventDefault();
    const idLote = document.getElementById('analise-lote').value;
    if (!idLote || !document.getElementById('analise-tipo').value.trim()) {
        alert('Todos os campos são obrigatórios!');
        return;
    }
    try {
        const dados = await chamarServidor('POST', '/analises', {
            id_lote: idLote,
            tipo_analise: document.getElementById('analise-tipo').value.trim(),
            resultado: document.getElementById('analise-resultado').value,
            observacao: document.getElementById('analise-observacao').value.trim()
        });
        document.getElementById('analise-tipo').value = '';
        document.getElementById('analise-observacao').value = '';
        if(dados.loteReprovado && dados.jaExpedido){
            const lote = lotes.find((lote) => lote.id_lote == idLote);
            mostrarMensagem('Lote reprovado e já expedido: veja os clientes afetados.');
            await irParaRastreio(lote.codigo_lote);
            return;
        }
        if(dados.loteEmQuarentena){
            mostrarMensagem('Análise Registrada. o Lote foi colocado em Quarentena');
        }
        else{
            mostrarMensagem(dados.loteReprovado ? 'Análise registrada. O lote foi reprovado.' : 'Análise registrada.');
        }
        await mostrarQualidade();
    } 
    catch (ex) {
        alert(ex.message);
    }
}

function lotesParaExpedir() {
    const lista = [];
    for (let i = 0; i < lotes.length; i++) {
        if (lotes[i].status_exibido === 'Disponivel' && lotes[i].saldo_atual > 0) {
            lista.push(lotes[i]);
        }
    }
    return lista;
}

async function mostrarExpedicao() {
    await carregarLotes();
    await carregarClientes();

    let i;
    const opCli = [],
        opLote = [];
    for (i = 0; i < clientes.length; i++) {
        opCli.push([clientes[i].id_cliente, clientes[i].nome]);
    }
    const disponiveis = lotesParaExpedir();
    for (i = 0; i < disponiveis.length; i++) {
        const lote = disponiveis[i];
        opLote.push([lote.id_lote, `${lote.codigo_lote} · ${lote.produto} · vence ${new Date(lote.data_validade.substring(0, 10) + 'T00:00:00').toLocaleDateString('pt-BR')} · saldo ${Number(lote.saldo_atual).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}`]);
    }
    preencherLista('exp-cliente', opCli, 'Selecione…');
    preencherLista('exp-lote', opLote);

    let linhas = [];
    for (i = 0; i < expedicaoAtual.length; i++) {
        linhas.push([limparTexto(expedicaoAtual[i].codigo), limparTexto(expedicaoAtual[i].produto), Number(expedicaoAtual[i].quantidade).toLocaleString('pt-BR', { maximumFractionDigits: 2 }), `<button class="botao pequeno" onclick="removerDaExpedicao(${i})">Remover</button>`]);
    }
    document.getElementById('exp-itens').innerHTML = criarTabela(['Lote', 'Produto', 'Quantidade', ''], linhas, 'Nenhum lote adicionado ainda. Escolha um lote ao lado e clique em Adicionar.');

    const expedicoes = await chamarServidor('GET', '/expedicoes');
    const filtroCli = document.getElementById('filtro-exp-cliente').value.trim().toUpperCase();
    const filtroCod = document.getElementById('filtro-exp-lote').value.trim().toUpperCase();
    linhas = [];
    for (i = 0; i < expedicoes.length; i++) {
        if (filtroCli !== '' && !String(expedicoes[i].cliente).toUpperCase().includes(filtroCli)) {
            continue;
        }
        if (filtroCod !== '') {
            let achouLote = false;
            for (let k = 0; k < expedicoes[i].itens.length; k++) {
                if (String(expedicoes[i].itens[k].codigo_lote).toUpperCase().includes(filtroCod)) {
                    achouLote = true;
                }
            }
            if (!achouLote) {
                continue;
            }
        }
        let texto = '';
        for (let j = 0; j < expedicoes[i].itens.length; j++) {
            texto += `${linkRastreio(expedicoes[i].itens[j].codigo_lote)} (${Number(expedicoes[i].itens[j].quantidade).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}) `;
        }
        linhas.push([
            `#${expedicoes[i].id_expedicao}`,
            new Date(expedicoes[i].data_expedicao.substring(0, 10) + 'T00:00:00').toLocaleDateString('pt-BR') + ' ' + expedicoes[i].data_expedicao.substring(11, 16),
            limparTexto(expedicoes[i].cliente),
            texto,
            String(limparTexto(expedicoes[i].status)).replace('Disponivel', 'Disponível').replace('Em producao', 'Em produção').replace('Concluida', 'Concluída'),
            limparTexto(expedicoes[i].usuario)
        ]);
    }
    document.getElementById('exp-lista').innerHTML = tabelaComPaginas('expedicoes', ['Nº', 'Data', 'Cliente', 'Lotes', 'Status', 'Usuário'], linhas, 'Nenhuma expedição encontrada.', 'mostrarExpedicao');
}

function selecionarLotePorCodigo(codigo) {
    let cod = String(codigo || '').trim();
    if (cod.includes('lote=')) {
        try {
            cod = decodeURIComponent(cod.split('lote=')[1]);
        } 
        catch (erro) {
            document.getElementById('exp-erro').textContent = 'Código QR Inválido.';
            return false;
        }
    }
    cod = cod.toUpperCase();
    document.getElementById('exp-codigo').value = cod;
    document.getElementById('exp-erro').textContent = '';
    if (cod === '') {
        return false;
    }

    const disponiveis = lotesParaExpedir();
    for (let i = 0; i < disponiveis.length; i++) {
        if (disponiveis[i].codigo_lote.toUpperCase() === cod) {
            document.getElementById('exp-lote').value = disponiveis[i].id_lote;
            document.getElementById('exp-erro').textContent = '';
            document.getElementById('exp-quantidade').focus();
            return true;
        }
    }
    let motivo = `Lote ${cod} não encontrado.`;

    for (let i = 0; i < lotes.length; i++) {
        if (lotes[i].codigo_lote.toUpperCase() === cod) {
            motivo = `O lote ${cod} está "${lotes[i].status_exibido}"${lotes[i].saldo_atual <= 0 ? ' e sem saldo' : ''} e não pode ser expedido.`;
        }
    }
    document.getElementById('exp-erro').textContent = motivo;
    return false;
}

let camera = null;
let lendoCamera = false;

async function lerQRCamera() {
    const video = document.getElementById('exp-camera');
    document.getElementById('exp-erro').textContent = '';

    if(lendoCamera) {
        pararCamera();
        return;
    }
    if (!('BarcodeDetector' in window) || !navigator.mediaDevices?.getUserMedia) {
        document.getElementById('exp-erro').textContent = 'Este navegador não lê QR pela câmera. Digite o código do lote.';
        return;
    }
    try {
        const leitor = new BarcodeDetector({ formats: ['qr_code'] });
        camera = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        lendoCamera = true;
        video.srcObject = camera;
        video.hidden = false;
        await video.play();
        procurarQR(leitor, video);
    } catch (erro) {
        pararCamera();
        document.getElementById('exp-erro').textContent = `Não foi possível abrir a câmera (${erro.message}). Digite o código do lote.`;
    }
}

async function procurarQR(leitor, video) {
    if (!lendoCamera) {
        return;
    }
    const achados = await leitor.detect(video);

    if (achados.length > 0) {
        const texto = achados[0].rawValue;
        const codigo = texto.includes('lote=') ? texto.split('lote=')[1].split('&')[0] : texto;

        pararCamera();
        location.hash = `lote=${encodeURIComponent(codigo)}`;
        sair();
        return;
    }
    setTimeout(() => {
        procurarQR(leitor, video);
    }, 300);
}

function pararCamera() {
    if (camera) {
        const trilhas = camera.getTracks();
        for (let i = 0; i < trilhas.length; i++) {
            trilhas[i].stop();
        }
    }
    camera = null;
    lendoCamera = false;
    document.getElementById('exp-camera').hidden = true;
}

function adicionarNaExpedicao(e) {
    e.preventDefault();
    const lote = lotes.find((lote) => lote.id_lote == document.getElementById('exp-lote').value);
    const quantidade = Number(document.getElementById('exp-quantidade').value);

    let jaUsado = 0;
    for (let i = 0; i < expedicaoAtual.length; i++) {
        if (lote && expedicaoAtual[i].id_lote == lote.id_lote) {
            jaUsado += expedicaoAtual[i].quantidade;
        }
    }
    if(!lote) {
        alert('Selecione um lote!');
        return;
    }
    if(!Number.isFinite(quantidade) || quantidade <= 0) {
        alert('Informe uma quantidade válida!');
        return;
    }
    if(quantidade > lote.saldo_atual - jaUsado) {
        alert(`Quantidade acima do saldo (disponível: ${Number(lote.saldo_atual - jaUsado).toLocaleString('pt-BR', { maximumFractionDigits: 2 })})!`);
        return;
    }

    const disponiveis = lotesParaExpedir();
    for (let i = 0; i < disponiveis.length; i++) {
        const outro = disponiveis[i];
        if (outro.id_produto === lote.id_produto && outro.data_validade < lote.data_validade) {
            if (!confirm(`O lote ${outro.codigo_lote} vence antes (${new Date(outro.data_validade.substring(0, 10) + 'T00:00:00').toLocaleDateString('pt-BR')}). Deseja usar ${lote.codigo_lote} mesmo assim?`)) {
                return;
            }
            break;
        }
    }
    guardarNaExpedicao(lote, quantidade);
}

function guardarNaExpedicao(lote, quantidade) {
    if(expedicaoAtual.some(item => item.id_lote === lote.id_lote)) {
        mostrarMensagem(`O lote ${lote.codigo_lote} já foi adicionado.`);
        return;
    }

    expedicaoAtual.push({ id_lote: lote.id_lote, codigo: lote.codigo_lote, produto: lote.produto, quantidade });
    document.getElementById('exp-quantidade').value = '';
    document.getElementById('exp-codigo').value = '';
    mostrarMensagem(`Lote ${lote.codigo_lote} adicionado.`);
    mostrarExpedicao();
    document.getElementById('exp-codigo').focus();
}

function removerDaExpedicao(posicao) {
    expedicaoAtual.splice(posicao, 1);
    mostrarExpedicao();
}

async function cancelarExpedicao() {
    if (!confirm('Cancelar a expedição e remover os lotes adicionados?')) {
        return;
    }
    expedicaoAtual = [];
    await mostrarExpedicao();
}

function confirmarExpedicao() {
    const cliente = document.getElementById('exp-cliente').value;
    if (cliente === '') {
        mostrarMensagem('Selecione o cliente.');
        return;
    }
    if (expedicaoAtual.length === 0) {
        mostrarMensagem('Adicione ao menos um lote.');
        return;
    }
    enviarExpedicao();
}

async function enviarExpedicao() {
    if(!document.getElementById('exp-cliente').value) {
        mostrarMensagem('Selecione um cliente.');
        return;
    }
    if(expedicaoAtual.length === 0) {
        mostrarMensagem('Adicione ao menos um lote.');
        return;
    }

    const itens = [];
    for (let i = 0; i < expedicaoAtual.length; i++) {
        itens.push({ id_lote: expedicaoAtual[i].id_lote, quantidade: expedicaoAtual[i].quantidade });
    }
    try {
        const dados = await chamarServidor('POST', '/expedicoes', { id_cliente: document.getElementById('exp-cliente').value, itens });
        expedicaoAtual = [];
        mostrarMensagem(`Expedição #${dados.id_expedicao} registrada.`);
        await mostrarExpedicao();
    } catch (ex) {
        mostrarMensagem(ex.message);
    }
}

async function mostrarRastreio() {
    await carregarLotes();
    let html = '';
    for (let i = 0; i < lotes.length; i++) {
        html += `<option value="${limparTexto(lotes[i].codigo_lote)}">${limparTexto(lotes[i].produto)}</option>`;
    }
    document.getElementById('lista-de-lotes').innerHTML = html;
    desenharRastreio();
}

async function buscarRastreio(e) {
    if (e) {
        e.preventDefault();
    }
    let codigo = document.getElementById('rastreio-lote').value.trim();

    if (codigo.includes('lote=')) {
        try {
            codigo = decodeURIComponent(codigo.split('lote=')[1]);
        } 
        catch (erro) {
            mostrarMensagem('Código de rastreabilidade inválido.');
            return;
        }
    }
    codigo = codigo.toUpperCase();
    document.getElementById('rastreio-lote').value = codigo;
    rastreio = null;
    if (codigo === '') {
        desenharRastreio();
        return;
    }

    await carregarLotes();
    let achado = null;
    for (let i = 0; i < lotes.length; i++) {
        if (lotes[i].codigo_lote === codigo) {
            achado = lotes[i];
        }
    }
    if (!achado) {
        document.getElementById('rastreio-vazio').hidden = false;
        document.getElementById('rastreio-corpo').hidden = true;
        document.getElementById('rastreio-vazio').textContent = 'Lote não encontrado.';
        return;
    }
    try {
        rastreio = await chamarServidor('GET', `/lotes/${achado.id_lote}/rastreio`);
    } 
    catch(erro) {
        mostrarMensagem(erro.message);
        return;
    }
    desenharRastreio();
}

function trocarAbaRastreio(aba) {
    abaRastreio = aba;
    desenharRastreio();
}

function desenharRastreio() {
    document.getElementById('rastreio-vazio').hidden = rastreio !== null;
    document.getElementById('rastreio-corpo').hidden = rastreio === null;
    if (rastreio === null) {
        document.getElementById('rastreio-vazio').textContent = 'Informe um código de lote para rastrear.';
        return;
    }
    const lote = rastreio.lote;
    document.getElementById('rastreio-aba-frente').setAttribute('aria-selected', abaRastreio === 'f');
    document.getElementById('rastreio-aba-tras').setAttribute('aria-selected', abaRastreio === 't');

    const diasValidade = Math.round((new Date(lote.data_validade.substring(0, 10) + 'T00:00:00') - new Date(new Date().toLocaleDateString('sv-SE') + 'T00:00:00')) / 86400000);
    const textoValidade = new Date(lote.data_validade.substring(0, 10) + 'T00:00:00').toLocaleDateString('pt-BR') + (diasValidade < 0 ? ` (vencido há ${Math.abs(diasValidade)} d)` : ` (${diasValidade === 0 ? 'vence hoje' : `faltam ${diasValidade} d`})`);
    let destinos = '';
    for (let posicao = 0; posicao < rastreio.expedicoes.length; posicao++) {
        const envio = rastreio.expedicoes[posicao];
        destinos += `<li>${limparTexto(envio.cliente)} (${limparTexto(envio.cidade)}) · ${Number(envio.quantidade).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} ${limparTexto(lote.unidade_medida)} · ${new Date(envio.data_expedicao.substring(0, 10) + 'T00:00:00').toLocaleDateString('pt-BR')}</li>`;
    }
    document.getElementById('rastreio-ficha').innerHTML =
        `<div class="ficha"><div class="ficha-dados"><h2>Ficha do lote ${limparTexto(lote.codigo_lote)} ${etiquetaStatus(lote.status_exibido)}</h2>` +
        `<dl class="dados">` +
        `<dt>Produto</dt><dd>${limparTexto(lote.produto)}</dd>` +
        `<dt>Fornecedor</dt><dd>${limparTexto(lote.fornecedor)} (${limparTexto(lote.cidade_fornecedor)})</dd>` +
        `<dt>Fabricado em</dt><dd>${new Date(lote.data_fabricacao.substring(0, 10) + 'T00:00:00').toLocaleDateString('pt-BR')}</dd>` +
        `<dt>Validade</dt><dd>${textoValidade}</dd>` +
        `<dt>Quantidade</dt><dd>${Number(lote.quantidade_inicial).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} ${limparTexto(lote.unidade_medida)} produzidos · saldo ${Number(lote.saldo_atual).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}</dd>` +
        `<dt>Ordem de produção</dt><dd>Ordem ${lote.id_ordem} · ${String(limparTexto(lote.status_ordem)).replace('Disponivel', 'Disponível').replace('Em producao', 'Em produção').replace('Concluida', 'Concluída')} · responsável ${limparTexto(lote.responsavel_ordem)}</dd>` +
        `<dt>Enviado para</dt><dd>${destinos ? `<ul>${destinos}</ul>` : 'Ainda não expedido'}</dd>` +
        `</dl></div><div class="ficha-qr"><canvas id="rastreio-qrcode" width="150" height="150" aria-label="QR code do lote"></canvas>` +
        `<small>QR de uso interno: quem não tem login só vê o código do lote.</small></div></div>`;
    desenharQR(document.getElementById('rastreio-qrcode'), `${location.href.split('#')[0]}#lote=${encodeURIComponent(lote.codigo_lote)}`);

    const cabecalho = `<b>${limparTexto(lote.codigo_lote)}</b> · ${limparTexto(lote.produto)} ${etiquetaStatus(lote.status_exibido)}`;
    let html = '';
    let i;

    if (abaRastreio === 'f') {
        html = `<h2>Rastreio para frente</h2><ul class="arvore"><li>${cabecalho}`;
        if (rastreio.expedicoes.length > 0) {
            html += '<ul class="arvore">';
            for (i = 0; i < rastreio.expedicoes.length; i++) {
                const envio = rastreio.expedicoes[i];
                html += `<li>Expedição #${envio.id_expedicao} → <b>${limparTexto(envio.cliente)}</b> (${limparTexto(envio.cidade)}) · ${Number(envio.quantidade).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} ${limparTexto(lote.unidade_medida)} em ${new Date(envio.data_expedicao.substring(0, 10) + 'T00:00:00').toLocaleDateString('pt-BR')}</li>`;
            }
            html += '</ul>';
        }
        html += '</li></ul>';
        if (rastreio.expedicoes.length === 0) {
            html += '<p class="vazio">Este lote ainda não foi expedido.</p>';
        }

        const reprovado = lote.status_exibido === 'Reprovado';
        html += `<div class="aviso ${reprovado ? 'perigo' : ''}"><b>${reprovado ? 'Recall — lote reprovado. ' : 'Impacto do lote. '}</b>${rastreio.expedicoes.length} expedição(ões) e ${clientesDistintos()} cliente(s) afetado(s).</div>`;

        if (rastreio.expedicoes.length > 0) {
            const linhasCli = [];
            for (i = 0; i < rastreio.expedicoes.length; i++) {
                const envio = rastreio.expedicoes[i];
                linhasCli.push([
                    `#${envio.id_expedicao}`,
                    limparTexto(envio.cliente),
                    limparTexto(envio.cidade),
                    `${Number(envio.quantidade).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} ${limparTexto(lote.unidade_medida)}`,
                    new Date(envio.data_expedicao.substring(0, 10) + 'T00:00:00').toLocaleDateString('pt-BR')
                ]);
            }
            html += `<h3 style="margin-top:14px">Clientes afetados</h3>${criarTabela(['Expedição', 'Cliente', 'Cidade', 'Quantidade', 'Data'], linhasCli, '')}`;
        }

        const irmaos = lotesDaMesmaOrdem();
        if (irmaos.length > 0) {
            const linhasIrm = [];
            let disponiveisIrm = 0;
            for (i = 0; i < irmaos.length; i++) {
                if (irmaos[i].status === 'Disponivel') {
                    disponiveisIrm++;
                }
                linhasIrm.push([linkRastreio(irmaos[i].codigo_lote), limparTexto(irmaos[i].produto), etiquetaStatus(irmaos[i].status_exibido), `${Number(irmaos[i].saldo_atual).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} ${limparTexto(irmaos[i].unidade_medida)}`]);
            }
            html += `<h3 style="margin-top:14px">Outros lotes da mesma ordem de produção (ordem ${lote.id_ordem})</h3>${criarTabela(['Lote', 'Produto', 'Status', 'Saldo'], linhasIrm, '')}`;
            if (reprovado && disponiveisIrm > 0 && usuario.perfil !== 'Operador') {
                html += `<div class="linha nao-imprimir" style="margin-top:10px"><button class="botao" onclick="quarentenaDaOrdem()">` + `Colocar ${disponiveisIrm} lote(s) da ordem em quarentena (1 clique)</button></div>`;
            }
        }

        html += '<div class="linha nao-imprimir" style="margin-top:14px"><button class="botao principal" onclick="imprimirRecall()">Gerar relatório de recall (PDF)</button></div>' + '<p class="nota nao-imprimir">O botão abre a impressão do navegador: escolha "Salvar como PDF".</p>';
    } else {
        html = `<h2>Rastreio para trás</h2><ul class="arvore"><li>Fornecedor: <b>${limparTexto(lote.fornecedor)}</b> (${limparTexto(lote.cidade_fornecedor)})<ul class="arvore"><li>Ordem de produção <b>${lote.id_ordem}</b> · ${new Date(lote.data_inicio.substring(0, 10) + 'T00:00:00').toLocaleDateString('pt-BR')} a ${new Date(lote.data_final.substring(0, 10) + 'T00:00:00').toLocaleDateString('pt-BR')} · ${String(limparTexto(lote.status_ordem)).replace('Disponivel', 'Disponível').replace('Em producao', 'Em produção').replace('Concluida', 'Concluída')} · responsável: ${limparTexto(lote.responsavel_ordem)}<ul class="arvore"><li>${
            cabecalho
        } · fabricado em ${new Date(lote.data_fabricacao.substring(0, 10) + 'T00:00:00').toLocaleDateString('pt-BR')}, validade ${new Date(lote.data_validade.substring(0, 10) + 'T00:00:00').toLocaleDateString('pt-BR')}</li></ul></li></ul></li></ul>`;
    }
    document.getElementById('rastreio-painel').innerHTML = html;
    document.getElementById('rastreio-impressao').innerHTML =
        `<h1>Láctea Sul — Relatório de rastreio / recall</h1><p>Lote <b>${limparTexto(lote.codigo_lote)}</b> · ${limparTexto(lote.produto)} · status: ${String(limparTexto(lote.status_exibido)).replace('Disponivel', 'Disponível').replace('Em producao', 'Em produção').replace('Concluida', 'Concluída')} · emitido em ${new Date().toLocaleString('pt-BR').substring(0, 16)} por ${limparTexto(usuario.nome)}</p>`;

    const eventos = [];
    for (i = 0; i < rastreio.movimentacoes.length; i++) {
        const mov = rastreio.movimentacoes[i];
        eventos.push({ data: mov.data_movimentacao, texto: `${mov.tipo} de ${Number(mov.quantidade).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} — ${mov.motivo || ''}`, usuario: mov.usuario });
    }
    for (i = 0; i < rastreio.analises.length; i++) {
        const analise = rastreio.analises[i];
        eventos.push({ data: analise.data_analise, texto: `Análise "${analise.tipo_analise}": ${analise.resultado}${analise.observacao ? ` (${analise.observacao})` : ''}`, usuario: analise.usuario });
    }
    eventos.sort((primeiro, segundo) => {
        if(primeiro.data < segundo.data){
            return -1;
        }
        if(primeiro.data > segundo.data){
            return 1;
        }
        return 0;
    });
    let tempo = '';
    for (i = 0; i < eventos.length; i++) {
        tempo += `<li><b>${new Date(eventos[i].data.substring(0, 10) + 'T00:00:00').toLocaleDateString('pt-BR')} ${eventos[i].data.substring(11, 16)}</b> · ${limparTexto(eventos[i].texto)} · ${limparTexto(eventos[i].usuario)}</li>`;
    }
    document.getElementById('rastreio-historico').innerHTML = tempo || '<li>Sem movimentações.</li>';
}

function lotesDaMesmaOrdem() {
    const lista = [];
    for (let i = 0; i < lotes.length; i++) {
        if (lotes[i].id_ordem == rastreio.lote.id_ordem && lotes[i].id_lote != rastreio.lote.id_lote) {
            lista.push(lotes[i]);
        }
    }
    return lista;
}

async function quarentenaDaOrdem() {
    const irmaos = lotesDaMesmaOrdem();
    const alvos = [];
    for (let i = 0; i < irmaos.length; i++) {
        if (irmaos[i].status === 'Disponivel') {
            alvos.push(irmaos[i]);
        }
    }
    if (alvos.length === 0) {
        mostrarMensagem('Não há lotes disponíveis nessa ordem.');
        return;
    }
    if (!confirm(`Colocar ${alvos.length} lote(s) da ordem ${rastreio.lote.id_ordem} em quarentena?`)) {
        return;
    }
    await colocarEmQuarentena(alvos);
}

async function colocarEmQuarentena(alvos) {
    try {
        let i;
        for (i = 0; i < alvos.length; i++) {
            await chamarServidor('PUT', `/lotes/${alvos[i].id_lote}/status`, { status: 'Quarentena' });
        }
        mostrarMensagem(`${alvos.length} lote(s) em quarentena.`);
        await buscarRastreio();
    } catch (ex) {
        mostrarMensagem(ex.message);
    }
}

function imprimirRecall() {
    abaRastreio = 'f';
    desenharRastreio();
    window.print();
}

function clientesDistintos() {
    const nomes = [];
    for (let i = 0; i < rastreio.expedicoes.length; i++) {
        if (!nomes.includes(rastreio.expedicoes[i].cliente)) {
            nomes.push(rastreio.expedicoes[i].cliente);
        }
    }
    return nomes.length;
}

const nomeNaTela = { produto: 'produto', fornecedor: 'fornecedor', cliente: 'cliente', usuario: 'usuário' };

async function mostrarCadastros() {
    await carregarProdutos();
    await carregarFornecedores();
    await carregarClientes();
    usuarios = await chamarServidor('GET', '/usuarios');
    let i,
        linhas = [];

    for (i = 0; i < produtos.length; i++) {
        const produto = produtos[i];
        linhas.push([limparTexto(produto.nome), limparTexto(produto.categoria), limparTexto(produto.unidade_medida), produto.validade_dias, limparTexto(produto.status), botoesDaLinha('Produto', produto.id_produto)]);
    }
    document.getElementById('lista-produtos').innerHTML = criarTabela(['Nome', 'Categoria', 'Unidade', 'Validade (dias)', 'Status', 'Ações'], linhas, 'Nenhum produto.');

    linhas = [];
    for (i = 0; i < fornecedores.length; i++) {
        const fornecedor = fornecedores[i];
        linhas.push([limparTexto(fornecedor.nome), limparTexto(fornecedor.cnpj), limparTexto(fornecedor.telefone), limparTexto(fornecedor.cidade), botoesDaLinha('Fornecedor', fornecedor.id_fornecedor)]);
    }
    document.getElementById('lista-fornecedores').innerHTML = criarTabela(['Nome', 'CNPJ', 'Telefone', 'Cidade', 'Ações'], linhas, 'Nenhum fornecedor.');

    linhas = [];
    for (i = 0; i < clientes.length; i++) {
        const cliente = clientes[i];
        linhas.push([limparTexto(cliente.nome), limparTexto(cliente.cpf_cnpj), limparTexto(cliente.telefone), limparTexto(cliente.cidade), botoesDaLinha('Cliente', cliente.id_cliente)]);
    }
    document.getElementById('lista-clientes').innerHTML = criarTabela(['Nome', 'CPF/CNPJ', 'Telefone', 'Cidade', 'Ações'], linhas, 'Nenhum cliente.');

    linhas = [];
    for (i = 0; i < usuarios.length; i++) {
        linhas.push([limparTexto(usuarios[i].nome), limparTexto(usuarios[i].email), limparTexto(usuarios[i].perfil), limparTexto(usuarios[i].status), botoesDaLinha('Usuario', usuarios[i].id_usuario)]);
    }
    document.getElementById('lista-usuarios').innerHTML = criarTabela(['Nome', 'E-mail', 'Perfil', 'Status', 'Ações'], linhas, 'Nenhum usuário.');
}

function botoesDaLinha(tipo, id) {
    return `<button class="botao pequeno editar" type="button" onclick="editar${tipo}(${id})">Editar</button> ` + `<button class="botao pequeno excluir" type="button" onclick="excluir${tipo}(${id})">Excluir</button>`;
}

async function salvarCadastro(tipo, caminho, corpo) {
    try {
        const id = document.getElementById(`${tipo}-id`).value;

        if (id === '') {
            await chamarServidor('POST', caminho, corpo);
            mostrarMensagem('Cadastro realizado.');
        } else {
            await chamarServidor('PUT', `${caminho}/${id}`, corpo);
            mostrarMensagem('Alterações salvas.');
        }
        cancelarEdicao(tipo);
        await mostrarCadastros();
    } catch (erro) {
        alert(erro.message);
    }
}

function excluirCadastro(tipo, caminho, id, nome) {
    if (!confirm(`Excluir "${nome}"? Isso não pode ser desfeito.`)) {
        return;
    }
    apagarCadastro(tipo, caminho, id);
}

async function apagarCadastro(tipo, caminho, id) {
    try {
        await chamarServidor('DELETE', `${caminho}/${id}`);
        if (document.getElementById(`${tipo}-id`).value === String(id)) {
            cancelarEdicao(tipo);
        }
        mostrarMensagem('Registro excluído.');
        await mostrarCadastros();
    } catch (erro) {
        alert(erro.message);
    }
}

function comecarEdicao(tipo, id) {
    document.getElementById(`${tipo}-id`).value = id;
    document.getElementById(`${tipo}-titulo`).textContent = `Editando ${nomeNaTela[tipo]}`;
    document.getElementById(`${tipo}-botao`).textContent = 'Salvar alterações';
    document.getElementById(`${tipo}-cancelar`).hidden = false;
    if (tipo === 'produto' || tipo === 'usuario') {
        document.getElementById(`${tipo}-campo-status`).hidden = false;
    }
    document.getElementById(`formulario-${tipo}`).scrollIntoView();
}

function cancelarEdicao(tipo) {
    document.getElementById(`formulario-${tipo}`).reset();
    document.getElementById(`${tipo}-id`).value = '';
    document.getElementById(`${tipo}-titulo`).textContent = `Novo ${nomeNaTela[tipo]}`;
    document.getElementById(`${tipo}-botao`).textContent = `Cadastrar ${nomeNaTela[tipo]}`;
    document.getElementById(`${tipo}-cancelar`).hidden = true;
    if (tipo === 'produto' || tipo === 'usuario') {
        document.getElementById(`${tipo}-campo-status`).hidden = true;
    }
    if (tipo === 'usuario') {
        document.getElementById('usuario-rotulo-senha').textContent = 'Senha';
    }
}

function editarProduto(id) {
    const produto = produtos.find((item) => item.id_produto == id);
    document.getElementById('produto-nome').value = produto.nome;
    document.getElementById('produto-categoria').value = produto.categoria;
    document.getElementById('produto-unidade').value = produto.unidade_medida;
    document.getElementById('produto-dias').value = produto.validade_dias;
    document.getElementById('produto-status').value = produto.status;
    comecarEdicao('produto', id);
}

function excluirProduto(id) {
    excluirCadastro('produto', '/produtos', id, produtos.find((item) => item.id_produto == id).nome);
}

function salvarProduto(e) {
    e.preventDefault();
    const dias = Number(document.getElementById('produto-dias').value);
    if(!document.getElementById('produto-nome').value.trim() || !document.getElementById('produto-categoria').value.trim() || !document.getElementById('produto-unidade').value.trim()) {
        alert('Todos os campos são obrigatórios!');
        return;
    }
    if(!Number.isFinite(dias) || dias <= 0) {
        alert('Informe uma validade válida!');
        return;
    }
    salvarCadastro('produto', '/produtos', {
        nome: document.getElementById('produto-nome').value.trim(),
        categoria: document.getElementById('produto-categoria').value.trim(),
        unidade_medida: document.getElementById('produto-unidade').value.trim(),
        validade_dias: document.getElementById('produto-dias').value,
        status: document.getElementById('produto-status').value
    });
}

function editarFornecedor(id) {
    const fornecedor = fornecedores.find((item) => item.id_fornecedor == id);
    document.getElementById('fornecedor-nome').value = fornecedor.nome;
    document.getElementById('fornecedor-cnpj').value = fornecedor.cnpj;
    document.getElementById('fornecedor-telefone').value = fornecedor.telefone || '';
    document.getElementById('fornecedor-cidade').value = fornecedor.cidade;
    comecarEdicao('fornecedor', id);
}

function excluirFornecedor(id) {
    excluirCadastro('fornecedor', '/fornecedores', id, fornecedores.find((item) => item.id_fornecedor == id).nome);
}

function salvarFornecedor(e) {
    e.preventDefault();
    if (!document.getElementById('fornecedor-nome').value.trim() || !document.getElementById('fornecedor-cnpj').value.trim() || !document.getElementById('fornecedor-cidade').value.trim()) {
        alert('Todos os campos são obrigatórios!');
        return;
    }
    salvarCadastro('fornecedor', '/fornecedores', {
        nome: document.getElementById('fornecedor-nome').value.trim(),
        cnpj: document.getElementById('fornecedor-cnpj').value.trim(),
        telefone: document.getElementById('fornecedor-telefone').value.trim(),
        cidade: document.getElementById('fornecedor-cidade').value.trim()
    });
}

function editarCliente(id) {
    const cliente = clientes.find((item) => item.id_cliente == id);
    document.getElementById('cliente-nome').value = cliente.nome;
    document.getElementById('cliente-documento').value = cliente.cpf_cnpj;
    document.getElementById('cliente-telefone').value = cliente.telefone || '';
    document.getElementById('cliente-cidade').value = cliente.cidade;
    comecarEdicao('cliente', id);
}

function excluirCliente(id) {
    excluirCadastro('cliente', '/clientes', id, clientes.find((item) => item.id_cliente == id).nome);
}

function salvarCliente(e) {
    e.preventDefault();
    if (!document.getElementById('cliente-nome').value.trim() || !document.getElementById('cliente-documento').value.trim() || !document.getElementById('cliente-cidade').value.trim()) {
        alert('Todos os campos são obrigatórios!');
        return;
    }
    salvarCadastro('cliente', '/clientes', {
        nome: document.getElementById('cliente-nome').value.trim(),
        cpf_cnpj: document.getElementById('cliente-documento').value.trim(),
        telefone: document.getElementById('cliente-telefone').value.trim(),
        cidade: document.getElementById('cliente-cidade').value.trim()
    });
}

function editarUsuario(id) {
    const usuarioEditado = usuarios.find((item) => item.id_usuario == id);
    document.getElementById('usuario-nome').value = usuarioEditado.nome;
    document.getElementById('usuario-email').value = usuarioEditado.email;
    document.getElementById('usuario-senha').value = '';
    document.getElementById('usuario-perfil').value = usuarioEditado.perfil;
    document.getElementById('usuario-status').value = usuarioEditado.status;
    comecarEdicao('usuario', id);
    document.getElementById('usuario-rotulo-senha').textContent = 'Senha (deixe em branco para não mudar)';
}

function excluirUsuario(id) {
    excluirCadastro('usuario', '/usuarios', id, usuarios.find((item) => item.id_usuario == id).nome);
}

function salvarUsuario(e) {
    e.preventDefault();
    const precisaSenha = document.getElementById('usuario-id').value === '';
    if (!document.getElementById('usuario-nome').value.trim() || !document.getElementById('usuario-email').value.trim() || (precisaSenha && !document.getElementById('usuario-senha').value.trim())) {
        alert('Todos os campos são obrigatórios!');
        return;
    }
    salvarCadastro('usuario', '/usuarios', {
        nome: document.getElementById('usuario-nome').value.trim(),
        email: document.getElementById('usuario-email').value.trim(),
        senha: document.getElementById('usuario-senha').value,
        perfil: document.getElementById('usuario-perfil').value,
        status: document.getElementById('usuario-status').value
    });
}

const textosDeAjuda = {
    estoque: ['Mostra todos os lotes e quanto sobrou de cada um (saldo).', 'Use os filtros para achar um lote. Clique no código para ver o rastreio.', 'Os avisos no topo contam os lotes vencidos, os que vencem em 7 dias e os em quarentena.'],
    producao: ['1. Abra uma ordem de produção com as datas e a quantidade planejada.', '2. Quando terminar, encerre a ordem informando a quantidade produzida.', '3. Gere os lotes da ordem: o código e a validade são calculados sozinhos e o QR code já aparece.'],
    qualidade: ['Registre as análises dos lotes. Se o resultado for "Reprovado", o lote também é reprovado.', 'Lotes em quarentena ficam esperando aqui: use Liberar ou Reprovar.', 'Lote reprovado não volta atrás.'],
    expedicao: ['Escolha o cliente, adicione os lotes com as quantidades e confirme.', 'Você pode escolher o lote na lista, digitar o código ou ler o QR code com a câmera.', 'O sistema avisa se existe um lote do mesmo produto que vence antes.'],
    rastreio: ['Digite o código de um lote (ou leia o QR code) para ver a ficha dele.', '"Para frente" mostra para quem o lote foi. "Para trás" mostra de onde ele veio.', 'Em um recall, use o botão para gerar o relatório em PDF.'],
    cadastros: ['Cadastre produtos, fornecedores, clientes e usuários.', 'Use Editar para mudar um registro e Excluir para apagar.', 'Se o registro já foi usado (tem lotes, por exemplo), não dá para excluir: deixe como Inativo.']
};

function mostrarAjuda() {
    fecharAjuda();
    const fundo = document.createElement('div');
    fundo.id = 'janela-fundo';
    fundo.addEventListener('click', (evento) => {
        if (evento.target === fundo) {
            fecharAjuda();
        }
    });

    const janela = document.createElement('div');
    janela.className = 'janela';
    const titulo = document.createElement('h2');
    titulo.textContent = 'Ajuda';
    janela.appendChild(titulo);

    const lista = document.createElement('ul');
    lista.className = 'janela-lista';
    (textosDeAjuda[telaAtual] || []).forEach((texto) => {
        const item = document.createElement('li');
        item.textContent = texto;
        lista.appendChild(item);
    });
    janela.appendChild(lista);

    const rodape = document.createElement('div');
    rodape.className = 'janela-botoes';
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.className = 'botao principal';
    botao.textContent = 'Entendi';
    botao.addEventListener('click', fecharAjuda);
    rodape.appendChild(botao);
    janela.appendChild(rodape);

    fundo.appendChild(janela);
    document.body.appendChild(fundo);
    botao.focus();
}

function fecharAjuda() {
    const fundo = document.getElementById('janela-fundo');
    if (fundo) {
        fundo.remove();
    }
}

document.addEventListener('keydown', (evento) => {
    if (evento.key === 'Escape') {
        fecharAjuda();
    }
});

const formularios = {
    'form-login': entrar,
    'estoque-filtros': mostrarEstoque,
    'form-ordem': criarOrdem,
    'form-encerrar': encerrarOrdem,
    'form-lote': gerarLote,
    'form-analise': registrarAnalise,
    'form-expedicao': adicionarNaExpedicao,
    'form-rastreio': buscarRastreio,
    'formulario-produto': salvarProduto,
    'formulario-fornecedor': salvarFornecedor,
    'formulario-cliente': salvarCliente,
    'formulario-usuario': salvarUsuario
};

document.addEventListener('DOMContentLoaded', async () => {
    chaveLogin = localStorage.getItem('chaveLogin') || '';
    const usuarioSalvo = localStorage.getItem('usuario');

    if(usuarioSalvo) {
        try {
            usuario = JSON.parse(usuarioSalvo);
        } 
        catch(erro) {
            usuario = null;
            chaveLogin = '';
            localStorage.removeItem('chaveLogin');
            localStorage.removeItem('usuario');
        }
    }

    for(const idFormulario in formularios) {
        document.getElementById(idFormulario).addEventListener('submit', formularios[idFormulario]);
    }

    const veioDoQR = location.hash.includes('lote=');

    if(chaveLogin && usuario && !veioDoQR) {
        try {
            const dados = await chamarServidor('GET', '/sessao');
            usuario = dados.usuario;

            localStorage.setItem('usuario', JSON.stringify(usuario));
            document.getElementById('login').hidden = true;
            document.getElementById('app').hidden = false;
            document.getElementById('usuario-logado').textContent = `${usuario.nome} · ${usuario.perfil}`;

            montarMenu();
            const ultimaTela = localStorage.getItem('ultimaTela');
            const telaInicial = telasPermitidas().includes(ultimaTela) ? ultimaTela : permissoes[usuario.perfil][0];
            await irPara(telaInicial);
        } 
        catch(erro) {
            if(chaveLogin) {
                alert(erro.message);
            }
        }
    }
});