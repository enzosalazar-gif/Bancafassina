/* ==========================================================================
   BANCA FASSINA - SCRIPT
   1) Banner de cookies
   2) Formulário de pedido: retirada x entrega, máscaras, validação e WhatsApp
   ========================================================================== */

const WHATSAPP_NUMERO = '5519999999999'; // trocar pelo número real da banca

/* ---------- 1) Cookies ---------- */
(function cookies() {
    const banner = document.getElementById('banner-cookies');
    const botao = document.getElementById('btn-aceitar-cookies');
    if (!banner || !botao) return;

    try {
        if (localStorage.getItem('cookiesAceitos') === 'sim') {
            banner.classList.add('oculto');
        }
    } catch (e) { /* localStorage indisponível: mostra o banner */ }

    botao.addEventListener('click', () => {
        try { localStorage.setItem('cookiesAceitos', 'sim'); } catch (e) { /* ignora */ }
        banner.classList.add('oculto');
    });
})();

/* ---------- 2) Formulário de pedido ---------- */
(function formularioPedido() {
    const form = document.getElementById('form-pedido');
    if (!form) return;

    const radios = form.querySelectorAll('input[name="recebimento"]');
    const blocoRetirada = document.getElementById('bloco-retirada');
    const blocoEntrega = document.getElementById('bloco-entrega');
    const blocoData = document.getElementById('bloco-data');
    const camposEntrega = ['cep', 'cidade', 'rua', 'numero', 'bairro'].map(id => document.getElementById(id));
    const campoData = document.getElementById('data');
    const campoHora = document.getElementById('hora');
    const lblData = document.getElementById('lbl-data');
    const lblHora = document.getElementById('lbl-hora');
    const status = document.getElementById('form-status');
    const campoTel = document.getElementById('whatsapp');
    const campoCep = document.getElementById('cep');

    /* Marca o campo como "tocado" ao sair dele, para só então mostrar verde/vermelho */
    form.querySelectorAll('input, select, textarea').forEach(c => {
        c.addEventListener('blur', () => c.classList.add('tocado'));
    });
    form.addEventListener('reset', () => form.querySelectorAll('.tocado').forEach(c => c.classList.remove('tocado')));

    /* Data mínima = hoje (horário local) */
    const hoje = new Date();
    const iso = new Date(hoje.getTime() - hoje.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    campoData.min = iso;

    /* Mostra/esconde os blocos conforme a opção escolhida */
    function atualizarRecebimento() {
        const escolha = form.querySelector('input[name="recebimento"]:checked');
        const modo = escolha ? escolha.value : '';
        const entrega = modo === 'entrega';
        const retirada = modo === 'retirada';

        blocoRetirada.hidden = !retirada;
        blocoEntrega.hidden = !entrega;
        blocoData.hidden = !modo;

        camposEntrega.forEach(c => { c.required = entrega; });
        campoData.required = !!modo;
        campoHora.required = !!modo;

        lblData.textContent = entrega ? 'Data da entrega' : 'Data da retirada';
        lblHora.textContent = entrega ? 'Horário da entrega' : 'Horário da retirada';
    }
    radios.forEach(r => r.addEventListener('change', atualizarRecebimento));
    form.addEventListener('reset', () => setTimeout(() => { atualizarRecebimento(); status.textContent = ''; }, 0));
    atualizarRecebimento();

    /* Máscaras */
    campoTel.addEventListener('input', () => {
        const d = campoTel.value.replace(/\D/g, '').slice(0, 11);
        let v = d;
        if (d.length > 2) v = `(${d.slice(0, 2)}) ${d.slice(2)}`;
        if (d.length > 7) v = `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
        campoTel.value = v;
    });

    campoCep.addEventListener('input', () => {
        const d = campoCep.value.replace(/\D/g, '').slice(0, 8);
        campoCep.value = d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
    });

    /* Preenche endereço pelo CEP (ViaCEP). Se falhar, a pessoa digita à mão. */
    campoCep.addEventListener('blur', async () => {
        if (!/^\d{5}-\d{3}$/.test(campoCep.value)) return;
        try {
            const resp = await fetch(`https://viacep.com.br/ws/${campoCep.value.replace('-', '')}/json/`);
            if (!resp.ok) return;
            const dados = await resp.json();
            if (dados.erro) return;
            if (dados.logradouro) document.getElementById('rua').value = dados.logradouro;
            if (dados.bairro) document.getElementById('bairro').value = dados.bairro;
            if (dados.localidade) document.getElementById('cidade').value = dados.localidade;
        } catch (e) { /* sem internet ou bloqueado: segue manual */ }
    });

    /* Regra de negócio: domingo atende só até 13h; demais dias até 19h */
    function validarHorario() {
        campoHora.setCustomValidity('');
        if (!campoData.value || !campoHora.value) return;

        const [ano, mes, dia] = campoData.value.split('-').map(Number);
        const diaSemana = new Date(ano, mes - 1, dia).getDay(); // 0 = domingo
        const limite = diaSemana === 0 ? '13:00' : '19:00';

        if (campoHora.value < '07:00' || campoHora.value > limite) {
            campoHora.setCustomValidity(`Escolha um horário entre 07:00 e ${limite} para essa data.`);
        }
    }
    campoData.addEventListener('change', validarHorario);
    campoHora.addEventListener('change', validarHorario);

    /* Envio: valida e abre o WhatsApp com o pedido já escrito */
    form.addEventListener('submit', (evento) => {
        evento.preventDefault();
        validarHorario();

        if (!form.checkValidity()) {
            form.reportValidity();
            status.textContent = 'Revise os campos destacados e tente de novo.';
            return;
        }

        const f = new FormData(form);
        const modo = f.get('recebimento');
        const frutas = f.getAll('frutas');
        const dataBr = f.get('data').split('-').reverse().join('/');

        const linhas = [
            'Olá! Gostaria de fazer um pedido na Banca Fassina.',
            '',
            `*Nome:* ${f.get('nome')}`,
            `*WhatsApp:* ${f.get('whatsapp')}`,
            `*Tipo de pedido:* ${form.tipo.selectedOptions[0].text}`,
            `*Frutas:* ${frutas.length ? frutas.join(', ') : 'não informado'}`,
        ];
        if (f.get('mensagem').trim()) linhas.push(`*Observações:* ${f.get('mensagem').trim()}`);
        linhas.push('');

        if (modo === 'entrega') {
            const comp = f.get('complemento').trim();
            linhas.push('*Recebimento:* ENTREGA');
            linhas.push(`*Endereço:* ${f.get('rua')}, ${f.get('numero')}${comp ? ' - ' + comp : ''} - ${f.get('bairro')}, ${f.get('cidade')} (CEP ${f.get('cep')})`);
            linhas.push(`*Data/hora da entrega:* ${dataBr} às ${f.get('hora')}`);
        } else {
            linhas.push('*Recebimento:* RETIRADA NA BANCA');
            linhas.push(`*Data/hora da retirada:* ${dataBr} às ${f.get('hora')}`);
        }

        const url = `https://wa.me/${WHATSAPP_NUMERO}?text=${encodeURIComponent(linhas.join('\n'))}`;
        status.textContent = 'Abrindo o WhatsApp com o seu pedido...';
        window.open(url, '_blank', 'noopener');
    });
})();
