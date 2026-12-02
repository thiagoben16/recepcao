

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
        emailUsuario = meta.display_name || meta.full_name || meta.name || email.split('@')[0];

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

    const filtrados = obterRegistrosFiltrados();


    if (!filtrados.length) {
        mensagem('Não há registros para gerar relatório com os filtros atuais.');
        return;
    }

    const total = filtrados.length;
    const dataEmissao = new Date().toLocaleString('pt-BR');
    const filtroTitulo = categoria || 'Todas as Demandas';

    // Período automático (data mais antiga até a mais recente dos registros filtrados)
    const datasValidas = filtrados
        .map(r => new Date(r.data_hora))
        .filter(d => !Number.isNaN(d.getTime()))
        .sort((a, b) => a - b);

    const periodoTexto = datasValidas.length
        ? `${datasValidas[0].toLocaleDateString('pt-BR')} até ${datasValidas[datasValidas.length - 1].toLocaleDateString('pt-BR')}`
        : 'Período não informado';

    // 1. Estatísticas por Status
    const contarStatus = st => filtrados.filter(r => r.status === st).length;
    const pctNum = qtd => ((qtd / total) * 100);
    const pct = qtd => pctNum(qtd).toFixed(1).replace('.', ',') + '%';

    const concluidos = contarStatus('Concluído');
    const agendados = contarStatus('Agendado');
    const encaminhados = contarStatus('Encaminhado');
    const pendentes = contarStatus('Pendente');

    // 2. Agrupamento por Categoria (com barra de progresso visual)
    const mapaCategorias = {};
    filtrados.forEach(r => {
        const cat = r.categoria || 'Não informada';
        mapaCategorias[cat] = (mapaCategorias[cat] || 0) + 1;
    });

    const linhasCategorias = Object.entries(mapaCategorias)
        .sort((a, b) => b[1] - a[1])
        .map(([cat, qtd]) => `
            <tr>
                <td><strong>${escapar(cat)}</strong></td>
                <td class="txt-centro"><strong>${qtd}</strong></td>
                <td class="txt-centro">${pct(qtd)}</td>
                <td>
                    <div class="barra-progresso-bg">
                        <div class="barra-progresso-fill" style="width: ${pctNum(qtd).toFixed(0)}%"></div>
                    </div>
                </td>
            </tr>
        `).join('');

    // 3. Agrupamento por Atendente (com detalhamento de concluídos)
    const mapaAtendentes = {};
    filtrados.forEach(r => {
        const atd = r.usuario || 'Não identificado';
        if (!mapaAtendentes[atd]) {
            mapaAtendentes[atd] = { total: 0, concluidos: 0 };
        }
        mapaAtendentes[atd].total += 1;
        if (r.status === 'Concluído') {
            mapaAtendentes[atd].concluidos += 1;
        }
    });

    const linhasAtendentes = Object.entries(mapaAtendentes)
        .sort((a, b) => b[1].total - a[1].total)
        .map(([atd, info]) => `
            <tr>
                <td><strong>${escapar(atd)}</strong></td>
                <td class="txt-centro"><strong>${info.total}</strong></td>
                <td class="txt-centro">${info.concluidos}</td>
                <td class="txt-centro">${pct(info.total)}</td>
            </tr>
        `).join('');

    // 4. Linhas Detalhadas dos Atendimentos
    const classeStatus = st => ({
        'Concluído': 'st-concluido',
        'Agendado': 'st-agendado',
        'Encaminhado': 'st-encaminhado',
        'Pendente': 'st-pendente'
    }[st] || '');

    const linhasTabela = filtrados.map((r, index) => `
        <tr>
            <td class="txt-centro">${index + 1}</td>
            <td class="nowrap">${escapar(formatarData(r.data_hora))}</td>
            <td><strong>${escapar(r.categoria)}</strong></td>
            <td>${escapar(r.cidadao)}</td>
            <td class="nowrap">${escapar(r.telefone || '-')}</td>
            <td class="nowrap">${escapar(r.CPF || r.cpf || '-')}</td>
            <td>${escapar(r.descricao)}</td>
            <td>${escapar(r.usuario || '-')}</td>
            <td class="txt-centro">
                <span class="badge-print ${classeStatus(r.status)}">${escapar(r.status)}</span>
            </td>
        </tr>
    `).join('');

    const janela = window.open('', '_blank', 'width=1150,height=850');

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
                        <span class="relatorio-tag-oficial">RELATÓRIO OPERACIONAL DE ATENDIMENTO</span>
                        <h1>📋 Controle de Atividades - Recepção</h1>
                        <p><strong>Período dos registros:</strong> ${escapar(periodoTexto)}</p>
                        <p><strong>Filtro aplicado:</strong> ${escapar(filtroTitulo)} ${busca ? `| <strong>Busca:</strong> "${escapar(busca)}"` : ''}</p>
                    </div>
                    <div class="relatorio-meta">
                        <p><strong>Data de Emissão:</strong> ${escapar(dataEmissao)}</p>
                        <p><strong>Emitido por:</strong> ${escapar(emailUsuario || 'Recepção')}</p>
                        <p><strong>Total de Páginas / Registros:</strong> ${total} lançamento(s)</p>
                    </div>
                </header>

                <section class="relatorio-kpis">
                    <div class="kpi-box kpi-total">
                        <span>Total de Atendimentos</span>
                        <strong>${total}</strong>
                        <small>100% da base filtrada</small>
                    </div>
                    <div class="kpi-box kpi-concluido">
                        <span>Concluídos</span>
                        <strong>${concluidos}</strong>
                        <small>${pct(concluidos)} resolvidos</small>
                    </div>
                    <div class="kpi-box kpi-agendado">
                        <span>Agendados</span>
                        <strong>${agendados}</strong>
                        <small>${pct(agendados)} marcados</small>
                    </div>
                    <div class="kpi-box kpi-encaminhado">
                        <span>Encaminhados</span>
                        <strong>${encaminhados}</strong>
                        <small>${pct(encaminhados)} direcionados</small>
                    </div>
                    <div class="kpi-box kpi-pendente">
                        <span>Pendentes</span>
                        <strong>${pendentes}</strong>
                        <small>${pct(pendentes)} aguardando</small>
                    </div>
                </section>

                <section class="relatorio-resumos-grid">
                    <div class="resumo-bloco">
                        <h2>📊 Distribuição por Tipo de Demanda</h2>
                        <table class="relatorio-tabela">
                            <thead>
                                <tr>
                                    <th>Categoria / Demanda</th>
                                    <th class="txt-centro">Qtd.</th>
                                    <th class="txt-centro">%</th>
                                    <th>Participação</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${linhasCategorias}
                            </tbody>
                        </table>
                    </div>

                    <div class="resumo-bloco">
                        <h2>👤 Produtividade por Atendente</h2>
                        <table class="relatorio-tabela">
                            <thead>
                                <tr>
                                    <th>Atendente</th>
                                    <th class="txt-centro">Total</th>
                                    <th class="txt-centro">Concluídos</th>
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
                    <h2>📑 Detalhamento Cronológico dos Atendimentos (${total})</h2>
                    <table class="relatorio-tabela">
                        <thead>
                            <tr>
                                <th class="txt-centro">#</th>
                                <th>Data/Hora</th>
                                <th>Categoria</th>
                                <th>Cidadão / Origem</th>
                                <th>Telefone</th>
                                <th>CPF/RG</th>
                                <th>Descrição / Providência</th>
                                <th>Atendente</th>
                                <th class="txt-centro">Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${linhasTabela}
                        </tbody>
                    </table>
                </section>

                <footer class="relatorio-assinatura">
                    <div class="linha-assinatura">
                        <strong>${escapar(emailUsuario || 'Responsável pelo Preenchimento')}</strong><br>
                        <span>Responsável pela Recepção</span>
                    </div>
                    <div class="linha-assinatura">
                        <strong>Coordenação / Chefia Imediata</strong><br>
                        <span>Visto e Conferência</span>
                    </div>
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
            '<tr><td colspan="9">Carregando registros...</td></tr>';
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
        //gerarRelatorio();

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
        cpf: el('cpf').value.trim(),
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

function limparTudo() {
    if (el('registroForm')) {
        el('registroForm').reset();
        setDataAtual();
    }

    if (el('buscaTexto')) el('buscaTexto').value = '';
    if (el('filtroCategoria')) el('filtroCategoria').value = '';
    if (el('dataInicio')) el('dataInicio').value = '';
    if (el('dataFim')) el('dataFim').value = '';

    renderizarTabela();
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

function obterRegistrosFiltrados() {
    const busca = el('buscaTexto') ? el('buscaTexto').value.toLowerCase().trim() : '';
    const categoria = el('filtroCategoria') ? el('filtroCategoria').value : '';
    const dataInicio = el('dataInicio') ? el('dataInicio').value : '';
    const dataFim = el('dataFim') ? el('dataFim').value : '';

    return registros.filter(r => {
        const texto = [
            r.cidadao,
            r.descricao,
            r.telefone,
            r.CPF,
            r.cpf,
            r.categoria,
            r.usuario
        ].join(' ').toLowerCase();

        let dataRegistro = '';
        if (r.data_hora) {
            const raw = String(r.data_hora).trim();
            if (raw.includes('/')) {
                const [dia, mes, anoResto] = raw.split('/');
                dataRegistro = `${anoResto.slice(0, 4)}-${mes.padStart(2, '0')}-${dia.padStart(2, '0')}`;
            } else {
                const dt = new Date(raw);
                if (!Number.isNaN(dt.getTime())) {
                    dataRegistro = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
                } else {
                    dataRegistro = raw.slice(0, 10);
                }
            }
        }

        const passouTexto = texto.includes(busca);
        const passouCategoria = !categoria || r.categoria === categoria;
        const passouInicio = !dataInicio || (dataRegistro && dataRegistro >= dataInicio);
        const passouFim = !dataFim || (dataRegistro && dataRegistro <= dataFim);

        return passouTexto && passouCategoria && passouInicio && passouFim;
    });
}



// RENDERIZAR TABELA

function renderizarTabela() {
    if (!el('tabelaCorpo')) return;

    const busca = el('buscaTexto') ? el('buscaTexto').value.toLowerCase().trim() : '';
    const categoria = el('filtroCategoria') ? el('filtroCategoria').value : '';

   const filtrados = obterRegistrosFiltrados();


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
            <td>${escapar(r.cpf || '-')}</td>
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
    if (el('dataInicio')) el('dataInicio').addEventListener('change', renderizarTabela);
    if (el('dataFim')) el('dataFim').addEventListener('change', renderizarTabela);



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