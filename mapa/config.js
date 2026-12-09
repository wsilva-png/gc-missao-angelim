// Configuração do site dos GCs. Só a Project URL e a chave publishable (pública)
// ficam aqui. NUNCA coloque a chave secreta.
//
// Enquanto supabaseUrl estiver vazio, o site usa os GCs de exemplo de /data/gcs-exemplo.json.
(function () {
  window.GC_CONFIG = {
    supabaseUrl: '',
    supabaseAnonKey: '',

    // Cada campus tem o próprio endereço (/parnaiba, /piripiri). "ceps" é a faixa de CEP
    // (5 primeiros dígitos) usada para detectar o campus quando a pessoa digita o CEP.
    campus: [
      { id: 'parnaiba', nome: 'Parnaíba', uf: 'PI', centro: [-2.9046, -41.7766], zoom: 13, ceps: [64200, 64219] },
      { id: 'piripiri', nome: 'Piripiri', uf: 'PI', centro: [-4.2728, -41.7768], zoom: 14, ceps: [64260, 64269] }
    ],

    // Raio do círculo que mostra a região aproximada do GC (em metros). O ponto salvo
    // nunca é a casa: é uma referência próxima (praça, esquina, igreja do bairro).
    raioAproximado: 350
  };
})();
