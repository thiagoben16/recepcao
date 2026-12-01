

const TABELA = 'registros_recepcao';

const ID_PROJETO = 'xukcdcaqiowvrpavcryr';
const SUPABASE_URL = 'https://' + ID_PROJETO + '.supabase.co';
const SUPABASE_KEY = 'sb_publishable_460UPmw11OvNCTJNJbs2eA_yoDtl0Gl';


const STATUS = [
    'Concluído',
    'Agendado',
    'Encaminhado',
    'Pendente'
];


let registros = [];
let tokenUsuario = localStorage.getItem('sb_access_token') || '';
let emailUsuario = localStorage.getItem('sb_user_email') || '';




const el = id => document.getElementById(id);


async function fazerLogin(evento) {
    evento.preventDefault();

    const email = el('loginEmail').value.trim();
    const password = el('loginSenha').value;
    const botao = el('loginForm').querySelector('button[type="submit"]');

    botao.disabled = true;
    botao.textContent = 'Entrando...';

    try {
        const resposta = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
            method: 'POST',
            headers: {
                apikey: SUPABASE_KEY,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ email, password })
        });

        const dados = await resposta.json();

        if (!resposta.ok) {
            throw new Error(dados.error_description || dados.msg || 'E-mail ou senha inválidos');
        }

        const meta = dados.user?.user_metadata || {};
        tokenUsuario = dados.access_token;
        emailUsuario = meta.display_name || meta.full_name || meta.name || email.split('@');

        localStorage.setItem('sb_access_token', tokenUsuario);
        localStorage.setItem('sb_user_email', emailUsuario);

        el('loginForm').reset();
        await iniciarSistema();


    } catch (erro) {
        if (el('mensagemLogin')) {
            el('mensagemLogin').textContent = 'Erro ao entrar: ' + erro.message;
        }
     }finally {
        botao.disabled = false;
        botao.textContent = 'Entrar';
    }  
}

function fazerLogout() {
    tokenUsuario = '';
    emailUsuario = '';
    localStorage.removeItem('sb_access_token');
    localStorage.removeItem('sb_user_email');
    registros = [];

    if (el('sistema')) {
        el('sistema').removeAttribute('style');
        el('sistema').hidden = true;
    }

    if (el('telaLogin')) {
        el('telaLogin').removeAttribute('style');
        el('telaLogin').hidden = false;
    }
}


// CONEXÃO DIRETA COM SUPABASE

async function requisicaoSupabase(caminho, opcoes = {}) {
    const caminhoLimpo = caminho.replace(/^\/?rest\/v1\//, '').replace(/^\//, '');
    const resposta = await fetch(`${SUPABASE_URL}/rest/v1/${caminhoLimpo}`, {
        ...opcoes,
        headers: {
            apikey: SUPABASE_KEY,
            Authorization: `Bearer ${tokenUsuario}`,
            'Content-Type': 'application/json',
            ...opcoes.headers
        }
    });

    const texto = await resposta.text();

    if (resposta.status === 401) {
        fazerLogout();
        throw new Error('Sessão expirada. Faça login novamente.');
    }

    if (!resposta.ok) {
        throw new Error(texto || `Erro HTTP ${resposta.status}`);
    }

    return texto ? JSON.parse(texto) : null;
}



// MENSAGENS

function mensagem(texto) {
    alert(texto);
}

// INICIAR SISTEMA

async function iniciarSistema() {
    if (!tokenUsuario || tokenUsuario === 'undefined' || tokenUsuario === 'null') {
        fazerLogout();
        return;
    }

    if (el('telaLogin')) {
        el('telaLogin').removeAttribute('style');
        el('telaLogin').hidden = true;
    }

    if (el('sistema')) {
        el('sistema').removeAttribute('style');
        el('sistema').hidden = false;
    }

    if (el('usuarioLogado')) {
        el('usuarioLogado').textContent = emailUsuario ? `Atendente: ${emailUsuario}` : '';
    }

    if (el('conexao')) {
        el('conexao').textContent = 'Conectando ao Supabase...';
    }

    await carregarRegistros();
}

// GERAR E IMPRIMIR RELATÓRIO

// GERAR E IMPRIMIR RELATÓRIO GERENCIAL

function gerarRelatorio() {
    const busca = el('buscaTexto') ? el('buscaTexto').value.toLowerCase().trim() : '';
    const categoria = el('filtroCategoria') ? el('filtroCategoria').value : '';

    const filtrados = registros.filter(r => {
        const texto = [
            r.cidadao,
            r.descricao,
            r.telefone,
            r.categoria,
            r.usuario
        ].join(' ').toLowerCase();

        return (!categoria || r.categoria === categoria) &&
            texto.includes(busca);
    });

    if (!filtrados.length) {
        mensagem('Não há registros para gerar relatório com os filtros atuais.');
        return;
    }

    const total = filtrados.length;
    const dataEmissao = new Date().toLocaleString('pt-BR');
    const filtroTitulo = categoria || 'Todas as Demandas';

    // 1. Estatísticas por Status
    const contarStatus = st => filtrados.filter(r => r.status === st).length;
    const pct = qtd => ((qtd / total) * 100).toFixed(1).replace('.', ',') + '%';

    const concluidos = contarStatus('Concluído');
    const agendados = contarStatus('Agendado');
    const encaminhados = contarStatus('Encaminhado');
    const pendentes = contarStatus('Pendente');

    // 2. Agrupamento por Categoria (Demanda)
    const mapaCategorias = {};
    filtrados.forEach(r => {
        const cat = r.categoria || 'Não informada';
        mapaCategorias[cat] = (mapaCategorias[cat] || 0) + 1;
    });

    const linhasCategorias = Object.entries(mapaCategorias)
        .sort((a, b) => b - a)
        .map(([cat, qtd]) => `
            <tr>
                <td>${escapar(cat)}</td>
                <td class="txt-centro"><strong>${qtd}</strong></td>
                <td class="txt-centro">${pct(qtd)}</td>
            </tr>
        `).join('');

    // 3. Agrupamento por Atendente
    const mapaAtendentes = {};
    filtrados.forEach(r => {
        const atd = r.usuario || 'Não identificado';
        mapaAtendentes[atd] = (mapaAtendentes[atd] || 0) + 1;
    });

    const linhasAtendentes = Object.entries(mapaAtendentes)
        .sort((a, b) => b - a)
        .map(([atd, qtd]) => `
            <tr>
                <td>${escapar(atd)}</td>
                <td class="txt-centro"><strong>${qtd}</strong></td>
                <td class="txt-centro">${pct(qtd)}</td>
            </tr>
        `).join('');

    // 4. Linhas Detalhadas dos Atendimentos
    const linhasTabela = filtrados.map((r, index) => `
        <tr>
            <td class="txt-centro">${index + 1}</td>
            <td>${escapar(formatarData(r.data_hora))}</td>
            <td>${escapar(r.categoria)}</td>
            <td>${escapar(r.cidadao)}</td>
            <td>${escapar(r.telefone || '-')}</td>
            <td>${escapar(r.descricao)}</td>
            <td>${escapar(r.usuario || '-')}</td>
            <td><span class="status-badge-print">${escapar(r.status)}</span></td>
        </tr>
    `).join('');

    const janela = window.open('', '_blank', 'width=1100,height=800');

    janela.document.write(`
        <!DOCTYPE html>
        <html lang="pt-BR">
        <head>
            <meta charset="UTF-8">
            <title>Relatório Gerencial - Recepção</title>
            <link rel="stylesheet" href="style.css">
        </head>
        <body class="relatorio-print">

            <div class="relatorio-barra-acoes no-print">
                <span>Pré-visualização do Relatório Gerencial</span>
                <div class="relatorio-botoes">
                    <button type="button" class="btn btn-primary" onclick="window.print()">
                        🖨️ Imprimir Relatório / Salvar PDF
                    </button>
                    <button type="button" class="btn btn-danger" onclick="window.close()">
                        Fechar
                    </button>
                </div>
            </div>

            <div class="relatorio-folha">
                <header class="relatorio-cabecalho">
                    <div>
                        <h1>📋 Relatório Gerencial de Atendimentos - Recepção</h1>
                        <p><strong>Filtro aplicado:</strong> ${escapar(filtroTitulo)} ${busca ? `| <strong>Busca:</strong> "${escapar(busca)}"` : ''}</p>
                    </div>
                    <div class="relatorio-meta">
                        <p><strong>Data de Emissão:</strong> ${escapar(dataEmissao)}</p>
                        <p><strong>Emitido por:</strong> ${escapar(emailUsuario || 'Recepção')}</p>
                    </div>
                </header>

                <section class="relatorio-kpis">
                    <div class="kpi-box kpi-total">
                        <span>Total de Atendimentos</span>
                        <strong>${total}</strong>
                        <small>100% do período filtrado</small>
                    </div>
                    <div class="kpi-box kpi-concluido">
                        <span>Concluídos</span>
                        <strong>${concluidos}</strong>
                        <small>${pct(concluidos)}</small>
                    </div>
                    <div class="kpi-box kpi-agendado">
                        <span>Agendados</span>
                        <strong>${agendados}</strong>
                        <small>${pct(agendados)}</small>
                    </div>
                    <div class="kpi-box kpi-encaminhado">
                        <span>Encaminhados</span>
                        <strong>${encaminhados}</strong>
                        <small>${pct(encaminhados)}</small>
                    </div>
                    <div class="kpi-box kpi-pendente">
                        <span>Pendentes</span>
                        <strong>${pendentes}</strong>
                        <small>${pct(pendentes)}</small>
                    </div>
                </section>

                <section class="relatorio-resumos-grid">
                    <div class="resumo-bloco">
                        <h2>📊 Resumo por Tipo de Demanda</h2>
                        <table class="relatorio-tabela">
                            <thead>
                                <tr>
                                    <th>Categoria / Demanda</th>
                                    <th class="txt-centro">Qtd.</th>
                                    <th class="txt-centro">%</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${linhasCategorias}
                            </tbody>
                        </table>
                    </div>

                    <div class="resumo-bloco">
                        <h2>👤 Atendimentos por Atendente</h2>
                        <table class="relatorio-tabela">
                            <thead>
                                <tr>
                                    <th>Atendente</th>
                                    <th class="txt-centro">Qtd.</th>
                                    <th class="txt-centro">%</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${linhasAtendentes}
                            </tbody>
                        </table>
                    </div>
                </section>

                <section class="relatorio-detalhes">
                    <h2>📑 Detalhamento dos Registros (${total})</h2>
                    <table class="relatorio-tabela">
                        <thead>
                            <tr>
                                <th class="txt-centro">#</th>
                                <th>Data/Hora</th>
                                <th>Categoria</th>
                                <th>Cidadão / Origem</th>
                                <th>Telefone/Doc</th>
                                <th>Descrição</th>
                                <th>Atendente</th>
                                <th>Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${linhasTabela}
                        </tbody>
                    </table>
                </section>

                <footer class="relatorio-assinatura">
                    <div class="linha-assinatura">Assinatura do Responsável pela Recepção</div>
                    <div class="linha-assinatura">Visto da Coordenação</div>
                </footer>
            </div>

        </body>
        </html>
    `);

    janela.document.close();
}




// BUSCAR REGISTROS

async function carregarRegistros() {
    if (el('tabelaCorpo')) {
        el('tabelaCorpo').innerHTML =
            '<tr><td colspan="8">Carregando registros...</td></tr>';
    }

    try {
        registros = await requisicaoSupabase(
            `${TABELA}?select=*&order=id.desc`,
            {
                method: 'GET'
            }
        ) || [];

        if (el('conexao')) {
            el('conexao').textContent = 'Conectado ao Supabase';
        }

        renderizarTabela();
        atualizarEstatisticas();
        gerarRelatorio();

    } catch (erro) {
        console.error(erro);

        if (el('conexao')) {
            el('conexao').textContent = 'Erro na conexão';
        }

        mensagem('Erro ao buscar registros: ' + erro.message);
    }
}

// CADASTRAR REGISTRO

async function cadastrarRegistro(evento) {
    evento.preventDefault();

    const novoRegistro = {
        data_hora: el('dataHora').value,
        categoria: el('categoria').value,
        cidadao: el('cidadao').value.trim(),
        telefone: el('telefone').value.trim(),
        descricao: el('descricao').value.trim(),
        status: el('status').value,
        usuario: emailUsuario || 'Não identificado'
    };

    const botao = el('registroForm').querySelector('button[type="submit"]');

    botao.disabled = true;
    botao.textContent = 'Salvando...';

    try {
        await requisicaoSupabase(`${TABELA}`, {
            method: 'POST',
            headers: {
                'Prefer': 'return=minimal'
            },
            body: JSON.stringify(novoRegistro)
        });

        el('registroForm').reset();
        setDataAtual();
        await carregarRegistros();

        mensagem('Registro salvo com sucesso!');

    } catch (erro) {
        console.error(erro);
        mensagem('Erro ao salvar: ' + erro.message);

    } finally {
        botao.disabled = false;
        botao.textContent = 'Salvar Registro';
    }
}

// ALTERAR STATUS

async function alterarStatus(id, novoStatus) {
    if (!STATUS.includes(novoStatus)) return;

    try {
        await requisicaoSupabase(
            `${TABELA}?id=eq.${encodeURIComponent(id)}`,
            {
                method: 'PATCH',
                headers: {
                    'Prefer': 'return=minimal'
                },
                body: JSON.stringify({
                    status: novoStatus
                })
            }
        );

        await carregarRegistros();

    } catch (erro) {
        mensagem('Erro ao alterar status: ' + erro.message);
        await carregarRegistros();
    }
}

// EXCLUIR REGISTRO

async function excluirRegistro(id) {
    if (!confirm('Deseja realmente excluir este registro?')) return;

    try {
        await requisicaoSupabase(
            `${TABELA}?id=eq.${encodeURIComponent(id)}`,
            {
                method: 'DELETE'
            }
        );

        await carregarRegistros();

    } catch (erro) {
        mensagem('Erro ao excluir: ' + erro.message);
    }
}

// LIMPAR TODOS OS REGISTROS

async function limparTudo() {
    if (!confirm('ATENÇÃO! Deseja excluir TODOS os registros do banco?')) {
        return;
    }

    try {
        await requisicaoSupabase(
            `${TABELA}?id=gte.1`,
            {
                method: 'DELETE'
            }
        );

        await carregarRegistros();

    } catch (erro) {
        mensagem('Erro ao limpar registros: ' + erro.message);
    }
}

// DATA ATUAL

function setDataAtual() {
    if (!el('dataHora')) return;

    const agora = new Date();
    agora.setMinutes(agora.getMinutes() - agora.getTimezoneOffset());

    el('dataHora').value = agora.toISOString().slice(0, 16);
}

// ESCAPAR HTML

function escapar(texto) {
    return String(texto ?? '').replace(/[&<>"']/g, c => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    }[c]));
}

// FORMATAÇÃO DE DATA

function formatarData(data) {
    if (!data) return '';
    if (String(data).includes('/')) return data;

    const valor = new Date(data);

    return Number.isNaN(valor.getTime())
        ? data
        : valor.toLocaleString('pt-BR');
}

// CATEGORIAS

function getBadgeClass(categoria) {
    const classes = {
        'Atividades da Recepção': 'cat-Recepcao',
        'Telefones': 'cat-Telefones',
        'Agendamento Cadastro Único': 'cat-CadUnico',
        'Impressão de Folha Resumo': 'cat-FolhaResumo',
        'Demandas Saúde': 'cat-Saude',
        'Demandas COHAB': 'cat-Cohab',
        'Demandas Secretaria do Idoso': 'cat-Idoso',
        'Demandas CMTU': 'cat-CMTU',
        'Demais Demandas': 'cat-Demais'
    };

    return classes[categoria] || 'cat-Demais';
}

// RENDERIZAR TABELA

function renderizarTabela() {
    if (!el('tabelaCorpo')) return;

    const busca = el('buscaTexto') ? el('buscaTexto').value.toLowerCase().trim() : '';
    const categoria = el('filtroCategoria') ? el('filtroCategoria').value : '';

    const filtrados = registros.filter(r => {
        const texto = [
            r.cidadao,
            r.descricao,
            r.telefone,
            r.categoria,
            r.usuario
        ].join(' ').toLowerCase();


        return (!categoria || r.categoria === categoria) &&
            texto.includes(busca);
    });

    if (!filtrados.length) {
        el('tabelaCorpo').innerHTML =
            '<tr><td colspan="7">Nenhum registro encontrado.</td></tr>';
        return;
    }

    el('tabelaCorpo').innerHTML = filtrados.map(r => `
        <tr>
            <td>${escapar(formatarData(r.data_hora))}</td>
            <td>
                <span class="badge ${getBadgeClass(r.categoria)}">
                    ${escapar(r.categoria)}
                </span>
            </td>
            <td>${escapar(r.cidadao)}</td>
            <td>${escapar(r.telefone || '-')}</td>
            <td>${escapar(r.descricao)}</td>
            <td>${escapar(r.usuario || '-')}</td>
            <td>
                <select class="status-registro" data-id="${r.id}">
                    ${STATUS.map(s => `
                        <option value="${escapar(s)}"
                            ${r.status === s ? 'selected' : ''}>
                            ${escapar(s)}
                        </option>
                    `).join('')}
                </select>
            </td>
            <td>
                <button class="btn-excluir" data-id="${r.id}">
                    Excluir
                </button>
            </td>
        </tr>
    `).join('');
}

// ESTATÍSTICAS

function atualizarEstatisticas() {
    const container = el('estatisticas');
    if (!container) return;

    const contar = categoria =>
        registros.filter(r => r.categoria === categoria).length;

    const dados = [
        ['Total Geral', registros.length],
        ['CadÚnico / Folha',
            contar('Agendamento Cadastro Único') +
            contar('Impressão de Folha Resumo')],
        ['Saúde', contar('Demandas Saúde')],
        ['COHAB', contar('Demandas COHAB')],
        ['Sec. do Idoso', contar('Demandas Secretaria do Idoso')],
        ['CMTU', contar('Demandas CMTU')],
        ['Recepção / Tel.',
            contar('Atividades da Recepção') +
            contar('Telefones')],
        ['Demais Demandas', contar('Demais Demandas')]
    ];

    container.innerHTML = dados.map(([titulo, valor]) => `
        <div class="stat-card">
            <h3>${escapar(titulo)}</h3>
            <p>${valor}</p>
        </div>
    `).join('');
}

// EVENTOS E INICIALIZAÇÃO

document.addEventListener('DOMContentLoaded', () => {
    setDataAtual();
    iniciarSistema();
    if (el('loginForm')) {
        el('loginForm').addEventListener('submit', fazerLogin);
    }

    if (el('registroForm')) {
        el('registroForm').addEventListener('submit', cadastrarRegistro);
    }

    if (el('buscaTexto')) {
        el('buscaTexto').addEventListener('input', renderizarTabela);
    }

    if (el('filtroCategoria')) {
        el('filtroCategoria').addEventListener('change', renderizarTabela);
    }

    if (el('btnLimparTudo')) {
        el('btnLimparTudo').addEventListener('click', limparTudo);
    }
    if (el('btnRelatorio')) {
        el('btnRelatorio').addEventListener('click', gerarRelatorio);
    }


    if (el('tabelaCorpo')) {
        el('tabelaCorpo').addEventListener('change', evento => {
            if (evento.target.classList.contains('status-registro')) {
                const id = evento.target.dataset.id;
                const novoStatus = evento.target.value;
                alterarStatus(id, novoStatus);
            }
        });

        el('tabelaCorpo').addEventListener('click', evento => {
            if (evento.target.classList.contains('btn-excluir')) {
                const id = evento.target.dataset.id;
excluirRegistro(id);
}
});
}
});