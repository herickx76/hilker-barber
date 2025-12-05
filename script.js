// --- IMPORTAÇÕES DO FIREBASE ---
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getDatabase, ref, push, onValue, remove, update } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";

// =================================================================
// ⚠️ COLOQUE SUAS CHAVES DO CÓDIGO ANTIGO AQUI ABAIXO ⚠️
// =================================================================
const firebaseConfig = {
  apiKey: "AIzaSyDeKklfZFMEA_eoHUyPOpTu7XyafMFFKlg",
  authDomain: "hilker-barbershop.firebaseapp.com",
  projectId: "hilker-barbershop",
  storageBucket: "hilker-barbershop.firebasestorage.app",
  messagingSenderId: "129875624626",
  appId: "1:129875624626:web:ba189c2e034cf771c1ffab",
  measurementId: "G-WFMZWWZC52"
};

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);
const auth = getAuth(app);

// Variável que decide qual pasta do banco usar
let dbRef = ref(db, 'agendamentos_barbearia'); 

// =================================================================
// 🔐 LOGIN E CONTROLE DE ACESSO
// =================================================================

const telaLogin = document.getElementById('tela-login');
const sistemaPrincipal = document.getElementById('sistema-principal');
const formLogin = document.getElementById('form-login');
const msgErro = document.getElementById('msg-erro');
const tituloPrincipal = document.querySelector('.header-text h1');

onAuthStateChanged(auth, (user) => {
    if (user) {
        // Pega o nome do usuário do email (ex: joao@hcc.com -> joao)
        const nomeUsuario = user.email.split('@')[0];
        
        // --- ADAPTADO PARA BARBEARIA ---
        // Você pode criar usuários diferentes (ex: barbeiro1@hcc.com, barbeiro2@hcc.com)
        // Por enquanto, todos salvam na mesma pasta 'agendamentos_barbearia'
        // Se quiser separar cadeiras, use a lógica abaixo:
        
        if (nomeUsuario === 'vip') {
             dbRef = ref(db, 'cadeira_vip');
             tituloPrincipal.innerText = "BARBEARIA - CADEIRA VIP 💎";
        } else {
             dbRef = ref(db, 'agendamentos_barbearia');
             tituloPrincipal.innerText = "BARBEARIA - GERAL 💈";
        }

        const nomeFormatado = nomeUsuario.toUpperCase();
        mostrarSistema(nomeFormatado);
        carregarDados(); // Carrega a agenda
    } else {
        telaLogin.style.display = 'flex';
        sistemaPrincipal.style.display = 'none';
    }
});

// Login
if (formLogin) {
    formLogin.addEventListener('submit', function(e) {
        e.preventDefault();
        let usuario = document.getElementById('login-usuario').value.trim().toLowerCase();
        const senha = document.getElementById('login-senha').value.trim();
        // Mantive o sufixo @hilker.com para facilitar, mas você pode criar os emails no Firebase Authentication
        const emailCompleto = `${usuario}@hilker.com`;

        signInWithEmailAndPassword(auth, emailCompleto, senha)
            .then(() => msgErro.style.display = 'none')
            .catch((error) => {
                msgErro.style.display = 'block';
                msgErro.innerText = "Login inválido! Verifique usuário e senha.";
            });
    });
}

function mostrarSistema(nome) {
    telaLogin.style.display = 'none';
    sistemaPrincipal.style.display = 'block';
    document.getElementById('usuario-logado').innerText = `Olá, ${nome}`;
}

window.fazerLogout = function() {
    signOut(auth).then(() => location.reload());
};

// =================================================================
// LÓGICA DE AGENDAMENTO (BARBEARIA)
// =================================================================

const form = document.getElementById('form-atendimento');
const listaClientes = document.getElementById('lista-clientes');
const campoDataCadastro = document.getElementById('data');
const gridHorarios = document.getElementById('grid-horarios');
const tituloMapa = document.getElementById('data-titulo-mapa');
const campoFiltro = document.getElementById('filtro-data-lista');

let atendimentos = [];
const hoje = new Date().toISOString().split('T')[0];

// Inicia com a data de hoje
if(campoDataCadastro) campoDataCadastro.value = hoje;
if(campoFiltro) {
    campoFiltro.value = hoje;
    campoFiltro.addEventListener('change', atualizarTela);
}
if(campoDataCadastro) campoDataCadastro.addEventListener('change', () => gerarMapaHorarios(campoDataCadastro.value));

// Cria os horários de 30 em 30 min (Comum em barbearia)
function popularSelectsHorario() {
    const selectPrincipal = document.getElementById('horario');
    const selectModal = document.getElementById('novo-horario-modal');
    if(!selectPrincipal) return;

    selectPrincipal.innerHTML = '<option value="">Escolha o horário...</option>';
    selectModal.innerHTML = '';
    
    // Barbearia abre as 08:00 e fecha as 20:00 (Ajuste aqui se precisar)
    const inicio = 8; 
    const fim = 20; 

    for (let h = inicio; h <= fim; h++) {
        const minutos = ["00", "30"];
        minutos.forEach(min => {
            if (h === fim && min === "30") return; // Não cria 20:30 se fecha as 20
            const horaFmt = `${String(h).padStart(2, '0')}:${min}`;
            
            const opt1 = document.createElement('option'); opt1.value = horaFmt; opt1.textContent = horaFmt; selectPrincipal.appendChild(opt1);
            const opt2 = document.createElement('option'); opt2.value = horaFmt; opt2.textContent = horaFmt; selectModal.appendChild(opt2);
        });
    }
}
popularSelectsHorario();

// Puxar dados do Firebase
function carregarDados() {
    onValue(dbRef, (snapshot) => {
        const data = snapshot.val();
        atendimentos = []; 
        if (data) {
            Object.keys(data).forEach(key => {
                atendimentos.push({ id: key, ...data[key] });
            });
        }
        atualizarTela();
        if(campoDataCadastro) gerarMapaHorarios(campoDataCadastro.value);
    });
}

// Renderizar Tabela
function atualizarTela() {
    if(!listaClientes) return;
    listaClientes.innerHTML = '';
    
    let somaDia = 0; 
    let somaMes = 0;
    
    const dataFiltro = campoFiltro ? campoFiltro.value : hoje;
    const mesAtualIso = new Date().toISOString().slice(0, 7);
    
    // Atualiza título do mapa
    if(tituloMapa) tituloMapa.innerText = `(${dataFiltro.split('-').reverse().join('/')})`;
    
    // Ordena por horário
    atendimentos.sort((a, b) => a.horario.localeCompare(b.horario));

    let temAgendamento = false;

    atendimentos.forEach(item => {
        // Exibe apenas clientes da DATA SELECIONADA
        if (item.data === dataFiltro) {
            temAgendamento = true;
            if (item.status === 'concluido') somaDia += item.valor;

            const tr = document.createElement('tr');
            tr.className = item.status;
            // Adaptação Mobile: data-label nos tds
            tr.innerHTML = `
                <td data-label="Hora"><strong>${item.horario}</strong></td>
                <td data-label="Cliente">${item.cliente}</td>
                <td data-label="Serviço">${item.procedimento}</td>
                <td data-label="Valor">R$ ${item.valor.toFixed(2).replace('.', ',')}</td>
                <td data-label="Ações">
                    <div class="acoes-container">
                        <button onclick="window.marcarCompareceu('${item.id}')" class="btn-acao btn-ok" title="Cortou"><i class="fas fa-check"></i></button>
                        <button onclick="window.abrirModalRemarcar('${item.id}')" class="btn-acao btn-remarcar" title="Mudar Hora"><i class="fas fa-clock"></i></button>
                        <button onclick="window.marcarCancelou('${item.id}')" class="btn-acao btn-cancel" title="Faltou"><i class="fas fa-times"></i></button>
                        <button onclick="window.excluirDefinitivo('${item.id}')" class="btn-acao btn-trash" title="Apagar"><i class="fas fa-trash"></i></button>
                    </div>
                </td>
            `;
            listaClientes.appendChild(tr);
        }

        // Calcula total do mês
        if (item.data.startsWith(mesAtualIso) && item.status === 'concluido') {
            somaMes += item.valor;
        }
    });

    if(!temAgendamento) {
        listaClientes.innerHTML = `<tr><td colspan="5" style="text-align:center; padding: 30px; color: #666;">Nenhum corte agendado para hoje.</td></tr>`;
    }

    if(document.getElementById('total-dia')) document.getElementById('total-dia').innerText = `R$ ${somaDia.toFixed(2).replace('.', ',')}`;
    if(document.getElementById('total-mes')) document.getElementById('total-mes').innerText = `R$ ${somaMes.toFixed(2).replace('.', ',')}`;
}

// Mapa Visual (Bolinhas verdes/vermelhas)
function gerarMapaHorarios(dataSelecionada) {
    if(!gridHorarios) return;
    gridHorarios.innerHTML = ''; 
    
    // Horário de funcionamento do mapa
    const horaInicio = 8; const horaFim = 20;
    const agendamentosDoDia = atendimentos.filter(a => a.data === dataSelecionada && a.status !== 'cancelado');
    
    for (let h = horaInicio; h <= horaFim; h++) {
        const minutos = ["00", "30"];
        minutos.forEach(min => {
            if (h === horaFim && min === "30") return;
            const horaStr = `${String(h).padStart(2, '0')}:${min}`;
            
            const ocupante = agendamentosDoDia.find(a => a.horario === horaStr);
            const div = document.createElement('div');
            
            if (ocupante) {
                div.className = 'slot ocupado';
                div.innerHTML = `<strong>${horaStr}</strong><span style="font-size:0.8rem">${ocupante.cliente.split(' ')[0]}</span>`;
            } else {
                div.className = 'slot livre';
                div.innerHTML = `<strong>${horaStr}</strong><span>LIVRE</span>`;
                div.onclick = function() { 
                    document.getElementById('horario').value = horaStr; 
                    document.getElementById('cliente').focus(); 
                };
            }
            gridHorarios.appendChild(div);
        });
    }
}

// Verificar se horário já tem gente
function verificarConflito(data, horario, ignorarId = null) {
    return atendimentos.some(a => a.data === data && a.horario === horario && a.status !== 'cancelado' && a.id !== ignorarId);
}

// Cadastrar no Banco
if(form) {
    form.addEventListener('submit', function(event) {
        event.preventDefault();
        const cliente = document.getElementById('cliente').value;
        const procedimento = document.getElementById('procedimento').value;
        const data = document.getElementById('data').value;
        const horario = document.getElementById('horario').value;
        const valor = parseFloat(document.getElementById('valor').value);

        if(!horario) { alert("Escolha um horário!"); return; }
        if (verificarConflito(data, horario)) { 
            if(!confirm(`O horário das ${horario} já tem gente. Quer agendar mesmo assim (Encaixe)?`)) return; 
        }

        push(dbRef, { cliente, procedimento, data, horario, valor, status: 'pendente' });
        form.reset();
        // Mantém a data selecionada para facilitar próximos agendamentos
        document.getElementById('data').value = data; 
        gerarMapaHorarios(data);
    });
}

// Funções Globais (acessíveis pelo HTML)
window.marcarCompareceu = function(id) { 
    update(childRef(id), { status: 'concluido' }); 
};

window.marcarCancelou = function(id) { 
    if(confirm("Cliente cancelou/faltou?")) {
        update(childRef(id), { status: 'cancelado' }); 
    }
};

window.excluirDefinitivo = function(id) { 
    if(confirm("Deletar esse registro para sempre?")) {
        remove(childRef(id)); 
    }
};

window.limparTudo = function() {
    if(confirm("PERIGO: Isso vai apagar TODOS os agendamentos da barbearia. Tem certeza??")) remove(dbRef);
};

// Helper para pegar a referência correta
function childRef(id) {
    // Gambiarra segura: pega a URL do dbRef e adiciona o ID
    const url = dbRef.toString();
    const pasta = url.includes('vip') ? 'cadeira_vip' : 'agendamentos_barbearia';
    return ref(db, `${pasta}/${id}`);
}

// Remarcar
window.abrirModalRemarcar = function(id) {
    const item = atendimentos.find(a => a.id === id);
    if(item) {
        document.getElementById('id-para-remarcar').value = id;
        document.getElementById('nova-data-modal').value = item.data;
        document.getElementById('novo-horario-modal').value = item.horario;
        document.getElementById('modal-remarcar').style.display = 'flex';
    }
};
window.fecharModal = function() { document.getElementById('modal-remarcar').style.display = 'none'; };

window.confirmarRemarcacao = function() {
    const id = document.getElementById('id-para-remarcar').value;
    const novaData = document.getElementById('nova-data-modal').value;
    const novoHorario = document.getElementById('novo-horario-modal').value;
    
    if(!novaData || !novoHorario) return;
    if(verificarConflito(novaData, novoHorario, id)) { if(!confirm("Horário já ocupado. Encaixar?")) return; }
    
    update(childRef(id), { data: novaData, horario: novoHorario, status: 'pendente' }).then(() => {
        alert("Agendamento atualizado!"); fecharModal();
    });
};

// Importar Texto
window.importarDados = function() {
    const texto = document.getElementById('campo-importar').value;
    if (!texto.trim()) return;
    const linhas = texto.split('\n'); let count = 0;
    
    linhas.forEach(linha => {
        if (!linha.trim()) return;
        const partes = linha.split(',').map(p => p.trim());
        if (partes.length >= 4) { // Nome, Serviço, Dia, Hora
            const nome = partes[0]; 
            const servico = partes[1]; 
            const dataRaw = partes[2]; 
            const horaRaw = partes[3];
            const valor = partes[4] ? parseFloat(partes[4]) : 0;
            
            // Tratamento simples de data (assume dia do mês atual)
            const hoje = new Date();
            const ano = hoje.getFullYear();
            const mes = String(hoje.getMonth() + 1).padStart(2, '0');
            const dataIso = `${ano}-${mes}-${dataRaw.padStart(2, '0')}`;
            
            push(dbRef, { cliente: nome, procedimento: servico, data: dataIso, horario: horaRaw, valor: valor, status: 'pendente' });
            count++;
        }
    });
    if(count > 0) { alert(`${count} clientes importados!`); document.getElementById('campo-importar').value = ''; }
};

// Exportar Excel
window.exportarRelatorio = function() {
    let html = "<table><tr><th>Data</th><th>Hora</th><th>Cliente</th><th>Serviço</th><th>Valor</th><th>Status</th></tr>";
    atendimentos.forEach(a => {
        html += `<tr><td>${a.data}</td><td>${a.horario}</td><td>${a.cliente}</td><td>${a.procedimento}</td><td>${a.valor}</td><td>${a.status}</td></tr>`;
    });
    html += "</table>";
    const a = document.createElement('a');
    a.href = 'data:application/vnd.ms-excel,' + encodeURIComponent(html);
    a.download = 'Relatorio_Barbearia.xls';
    a.click();
};