use super::*;

fn mapa_de(v: Value) -> Map<String, Value> {
    v.as_object().unwrap().clone()
}
fn seis(_: u32) -> u32 {
    6
}
/// Ana joga com Bruna (PV 20), Caio com Dario. Um mapa com metade aberta e um goblin.
fn mesa() -> Nucleo {
    let mut n = Nucleo::default();
    let mut g = |t: &str, i: Id, v: Value| n.gravar(t, i, mapa_de(v)).unwrap();
    g("personagem", 1, json!({ "nome": "Bruna", "dono": "ana", "segredo": "é filha do vilão", "retrato": 30,
        "carta": { "frente": 31, "entregue": false },
        "ficha": { "pv": 20, "prof": 2, "dv": "3d8", "atributos": { "DES": 14, "CON": 12 }, "salvaguardas": ["CON"],
            "recursos": [["Fôlego", 2, "1 no curto, todos no longo"], ["Fúria", 3, "descanso longo"]], "artefato": { "nome": "Relíquia" } } }));
    g("personagem", 2, json!({ "nome": "Dario", "dono": "caio", "ficha": { "pv": 10 } }));
    g("criatura", 5, json!({ "nome": "Goblin espião", "nome_publico": "Goblin", "lado": "Inimigo", "pv": 7, "ca": 13, "iniciativa": 0, "notas": "foge" }));
    g("imagem", 30, json!({ "nome": "Bruna", "tipo": "Retrato", "arquivo": 300, "mini": 301 }));
    g("imagem", 31, json!({ "nome": "Carta", "tipo": "Documento", "arquivo": 310 }));
    g("imagem", 40, json!({ "nome": "Cripta", "tipo": "Mapa", "arquivo": 400, "publica": 401, "largura": 1000, "altura": 1000,
        "marcadores": [{ "x": 0.9, "y": 0.5, "nome": "armadilha", "revelado": true }, { "x": 0.1, "y": 0.1, "nome": "porta", "revelado": true, "texto": "senha" }],
        "desenho": { "nevoa": true, "salas": [{ "id": 1, "pontos": "0,0 0.5,0 0.5,1 0,1" }], "passos": [{ "sala": 1, "abre": true }],
            "grade": { "ligada": true, "casas": 10, "x": 0, "y": 0 } } }));
    g("palco", 0, json!({ "modo": "mapa", "mapa": 40 }));
    g("peca", 50, json!({ "mapa": 40, "personagem": 1, "x": 0.05, "y": 0.05, "casas": 1, "revelada": true }));
    g("peca", 51, json!({ "mapa": 40, "nome": "Vulto", "x": 0.95, "y": 0.5, "casas": 1, "revelada": true }));
    g("npc", 60, json!({ "nome": "Duque", "segredo": "traidor", "conhecido": false }));
    g("texto", 70, json!({ "titulo": "Carta", "corpo": "venha só", "para": ["caio"] }));
    n.colher();
    n
}
fn lutando() -> Nucleo {
    let mut n = mesa();
    let montar = AcaoCombate::Montar { nome: "Cripta".into(), encontro: None, personagens: vec![1, 2], criaturas: vec![(5, 2)] };
    n.lutar(montar, &mut seis, 0).unwrap();
    for (id, valor) in [(1, 18), (2, 12), (3, 15), (4, 3)] {
        n.lutar(AcaoCombate::Iniciativa { id, valor: Some(valor) }, &mut seis, 0).unwrap();
    }
    n.lutar(AcaoCombate::Comecar, &mut seis, 0).unwrap();
    n
}
fn p(n: &Nucleo, id: Id) -> &Value {
    n.doc("personagem", id).unwrap()
}

#[test]
fn nenhum_segredo_sai_na_visao() {
    let mut n = lutando();
    n.gravar("acontecimento", 80, mapa_de(json!({ "titulo": "Futuro", "publico": "x", "segredo": "plano do mestre", "sessao": null }))).unwrap();
    n.gravar("acontecimento", 81, mapa_de(json!({ "titulo": "Passado", "publico": "y", "segredo": "plano do mestre", "sessao": 1 }))).unwrap();
    let ana = json!(n.visao("ana")).to_string();
    for segredo in ["vilão", "espião", "foge", "Duque", "traidor", "venha só", "armadilha", "senha", "Vulto", "Relíquia", "Futuro", "plano do mestre", "\"ca\"", "iniciativa\":"] {
        assert!(!ana.contains(segredo), "vazou “{segredo}”: {ana}");
    }
    assert!(ana.contains("Passado") && ana.contains("porta") && ana.contains("Goblin 1"));
    assert!(json!(n.visao("caio")).to_string().contains("venha só"));
}

#[test]
fn cada_um_baixa_so_o_que_ve() {
    let mut n = mesa();
    let v = n.arquivos_visiveis("ana");
    assert!(v.contains(&401) && v.contains(&301) && v.contains(&300));
    assert!(!v.contains(&400), "o mapa sem névoa nunca sai");
    assert!(!v.contains(&310), "a carta ainda não foi entregue");
    n.gravar("personagem", 1, mapa_de(json!({ "carta": { "frente": 31, "entregue": true } }))).unwrap();
    assert!(n.arquivos_visiveis("ana").contains(&310) && !n.arquivos_visiveis("caio").contains(&310));
    // Mostrar um mapa como se fosse imagem não fura a névoa.
    n.gravar("palco", 0, mapa_de(json!({ "modo": "imagem", "imagem": 40 }))).unwrap();
    assert!(!n.arquivos_visiveis("ana").contains(&400));
    // Nem uma ficha adulterada pelo jogador.
    n.gravar("personagem", 1, mapa_de(json!({ "ficha_aberta": true }))).unwrap();
    n.agir(Papel::Jogador("ana"), 1, AcaoPersonagem::Ficha { ficha: json!({ "pv": 20, "arquivo": 400, "x": { "mini": 400 } }) }, &mut seis).unwrap();
    assert!(!n.arquivos_visiveis("ana").contains(&400));
}

#[test]
fn jogador_so_mexe_no_que_e_dele() {
    let mut n = mesa();
    let caio = Papel::Jogador("caio");
    assert_eq!(n.agir(caio, 1, AcaoPersonagem::Dano { n: 5, critico: false }, &mut seis).unwrap_err(), SEM_PERMISSAO);
    assert_eq!(n.mover(caio, 50, 0.2, 0.2).unwrap_err(), SEM_PERMISSAO);
    assert_eq!(n.mover(caio, 51, 0.2, 0.2).unwrap_err(), SEM_PERMISSAO);
    let ana = Papel::Jogador("ana");
    assert_eq!(n.agir(ana, 1, AcaoPersonagem::DescansoLongo, &mut seis).unwrap_err(), SEM_PERMISSAO);
    assert_eq!(n.agir(ana, 1, AcaoPersonagem::Ficha { ficha: json!({}) }, &mut seis).unwrap_err(), SEM_PERMISSAO);
    assert!(n.agir(ana, 1, AcaoPersonagem::Dano { n: 5, critico: false }, &mut seis).is_ok());
}

#[test]
fn a_peca_anda_na_vez_e_fora_da_nevoa() {
    let mut n = mesa();
    let ana = Papel::Jogador("ana");
    assert_eq!(n.mover(ana, 50, 0.8, 0.5).unwrap_err(), "na_nevoa");
    assert!(n.mover(ana, 50, 0.25, 0.05).is_ok(), "fora de combate anda livre");
    n.gravar("config", 0, mapa_de(json!({ "movimento": "travado" }))).unwrap();
    assert_eq!(n.mover(ana, 50, 0.1, 0.1).unwrap_err(), "movimento_travado");

    let mut n = lutando();
    n.mover(ana, 50, 0.35, 0.05).unwrap();
    assert_eq!(n.combate().unwrap().andou, 4.5);
    assert_eq!(n.visao("ana")["combate"]["andou"], 4.5);
    n.proximo_turno(ana).unwrap();
    assert_eq!(n.mover(ana, 50, 0.1, 0.1).unwrap_err(), "fora_da_vez");
    assert_eq!(n.proximo_turno(ana).unwrap_err(), SEM_PERMISSAO);
    assert!(n.mover(Papel::Mestre, 50, 0.9, 0.9).is_ok(), "o mestre move sempre");
    // Mesmo na névoa, cada um enxerga a própria peça, e só ela.
    let da = |quem: &str| n.visao(quem)["mapa"]["pecas"].as_array().unwrap().len();
    assert_eq!((da("ana"), da("caio")), (1, 0));
}

#[test]
fn ordem_rodadas_e_quem_caiu() {
    let mut n = lutando();
    let nomes = |n: &Nucleo| n.visao("ana")["combate"]["lista"].as_array().unwrap().iter().map(|x| texto(x, "nome").to_string()).collect::<Vec<_>>();
    assert_eq!(nomes(&n), ["Bruna", "Goblin 1", "Dario", "Goblin 2"]);
    n.lutar(AcaoCombate::Dano { id: 3, n: 50, critico: false }, &mut seis, 0).unwrap();
    n.proximo_turno(Papel::Mestre).unwrap();
    assert_eq!(n.combate().unwrap().vez, 2, "pula o goblin caído");
    n.proximo_turno(Papel::Mestre).unwrap();
    n.proximo_turno(Papel::Mestre).unwrap();
    assert_eq!((n.combate().unwrap().vez, n.combate().unwrap().rodada), (1, 2));
    // Um oculto não aparece na lista, e a vez dele não deixa rastro.
    n.lutar(AcaoCombate::Oculto { id: 2 }, &mut seis, 0).unwrap();
    n.proximo_turno(Papel::Mestre).unwrap();
    let v = n.visao("ana")["combate"].clone();
    assert!(!v.to_string().contains("Dario") && v["lista"][0]["ativo"] == true);
}

#[test]
fn ferido_aparece_sem_numeros() {
    let mut n = lutando();
    n.lutar(AcaoCombate::Dano { id: 3, n: 4, critico: false }, &mut seis, 0).unwrap();
    let v = n.visao("ana")["combate"]["lista"][1].clone();
    assert!(v["ferido"] == true && v["pv"].is_null() && v["ficha"].is_null());
}

#[test]
fn condicao_com_prazo_acaba_no_turno_de_quem_a_tem() {
    let mut n = lutando();
    n.lutar(AcaoCombate::Condicao { id: 1, nome: "Cego".into(), rodadas: 1 }, &mut seis, 0).unwrap();
    n.lutar(AcaoCombate::Condicao { id: 3, nome: "Caído".into(), rodadas: 1 }, &mut seis, 0).unwrap();
    assert_eq!(p(&n, 1)["condicoes"], json!(["Cego"]));
    let f = n.proximo_turno(Papel::Mestre).unwrap();
    assert!(f.avisos[0].contains("Cego") && p(&n, 1)["condicoes"] == json!([]));
    n.proximo_turno(Papel::Mestre).unwrap();
    assert!(n.combate().unwrap().participantes.iter().all(|p| p.condicoes.is_empty()));
}

#[test]
fn queda_morte_e_volta() {
    let mut n = mesa();
    let m = Papel::Mestre;
    n.agir(m, 1, AcaoPersonagem::Temporarios { n: 5 }, &mut seis).unwrap();
    n.agir(m, 1, AcaoPersonagem::Dano { n: 25, critico: false }, &mut seis).unwrap();
    assert_eq!((Nucleo::pv(p(&n, 1)), inteiro(p(&n, 1), "falhas")), (0, 0));
    assert_eq!(p(&n, 1)["condicoes"], json!([INCONSCIENTE]));
    n.agir(m, 1, AcaoPersonagem::Dano { n: 1, critico: true }, &mut seis).unwrap();
    assert_eq!(inteiro(p(&n, 1), "falhas"), 2);
    n.agir(Papel::Jogador("ana"), 1, AcaoPersonagem::Morte, &mut |_| 20).unwrap();
    assert_eq!((Nucleo::pv(p(&n, 1)), inteiro(p(&n, 1), "falhas")), (1, 0));
    assert_eq!(p(&n, 1)["condicoes"], json!([]));
    n.agir(m, 1, AcaoPersonagem::Dano { n: 21, critico: false }, &mut seis).unwrap();
    assert!(Nucleo::morto(p(&n, 1)), "o que sobrou alcança o máximo de PV");
    n.agir(m, 1, AcaoPersonagem::Cura { n: 10 }, &mut seis).unwrap();
    assert_eq!(Nucleo::pv(p(&n, 1)), 0, "cura comum não alcança os mortos");
}

#[test]
fn concentracao_pede_teste() {
    let mut n = lutando();
    let ana = Papel::Jogador("ana");
    n.agir(ana, 1, AcaoPersonagem::Condicao { nome: CONCENTRANDO.into() }, &mut seis).unwrap();
    n.agir(ana, 1, AcaoPersonagem::Dano { n: 4, critico: false }, &mut seis).unwrap();
    assert_eq!(n.visao("ana")["meus"][0]["testes"], json!([10]));
    // 6 no dado, +1 de Constituição e +2 de proficiência: 9, abaixo de 10.
    let f = n.agir(ana, 1, AcaoPersonagem::Concentracao { modo: Modo::Normal }, &mut seis).unwrap();
    assert_eq!(f.rolagem.unwrap().2.total, 9);
    assert_eq!(p(&n, 1)["condicoes"], json!([]));
    assert_eq!(n.visao("ana")["meus"][0]["testes"], json!([]));
}

#[test]
fn descanso_devolve_o_que_a_ficha_diz() {
    let mut n = mesa();
    for nome in ["Fôlego", "Fúria"] {
        n.agir(Papel::Mestre, 1, AcaoPersonagem::Recurso { nome: nome.into(), gasto: 2 }, &mut seis).unwrap();
    }
    n.agir(Papel::Mestre, 1, AcaoPersonagem::DescansoCurto, &mut seis).unwrap();
    assert_eq!(p(&n, 1)["gastos"], json!({ "Fôlego": 1, "Fúria": 2 }));
    n.agir(Papel::Mestre, 1, AcaoPersonagem::DescansoLongo, &mut seis).unwrap();
    assert_eq!(p(&n, 1)["gastos"], json!({}));
}

#[test]
fn encerrar_guarda_no_diario_e_solta_as_pecas() {
    let mut n = lutando();
    n.gravar("peca", 52, mapa_de(json!({ "mapa": 40, "participante": 3, "nome": "Goblin espião 1", "x": 0.2, "y": 0.2, "revelada": true }))).unwrap();
    n.lutar(AcaoCombate::Dano { id: 3, n: 50, critico: false }, &mut seis, 0).unwrap();
    n.lutar(AcaoCombate::Encerrar, &mut seis, 1234).unwrap();
    assert!(n.combate().is_none());
    assert!(texto(n.doc("nota", 1234).unwrap(), "texto").contains("Derrotados: Goblin espião 1"));
    assert_eq!(n.doc("peca", 52).unwrap()["nome"], "Goblin 1", "fica só o nome que os jogadores conheciam");
}

#[test]
fn iniciativa_do_jogador_so_antes_da_luta() {
    let mut n = mesa();
    let montar = AcaoCombate::Montar { nome: "x".into(), encontro: None, personagens: vec![1], criaturas: vec![] };
    n.lutar(montar, &mut seis, 0).unwrap();
    assert_eq!(n.visao("ana")["combate"]["falta_iniciativa"], json!([1]));
    n.agir(Papel::Jogador("ana"), 1, AcaoPersonagem::Iniciativa { modo: Modo::Normal }, &mut seis).unwrap();
    assert_eq!(n.combate().unwrap().participantes[0].iniciativa, Some(8));
    n.lutar(AcaoCombate::Comecar, &mut seis, 0).unwrap();
    n.agir(Papel::Jogador("ana"), 1, AcaoPersonagem::Iniciativa { modo: Modo::Normal }, &mut |_| 19).unwrap();
    assert_eq!(n.combate().unwrap().participantes[0].iniciativa, Some(8));
}

#[test]
fn relogio_soma_as_consequencias_em_curso() {
    let mut n = mesa();
    n.gravar("relogio", 90, mapa_de(json!({ "nome": "secreto", "publico": "O cerco", "fatias": 6, "marcas": 1, "mostrar": true }))).unwrap();
    n.gravar("acontecimento", 91, mapa_de(json!({ "titulo": "t", "sessao": 1, "consequencias": [{ "relogio": 90, "fatias": 2 }] }))).unwrap();
    n.gravar("caminho", 92, mapa_de(json!({ "escolhas": { "1": 7 }, "opcoes": [{ "id": 7, "consequencias": [{ "relogio": 90, "fatias": 1 }] }, { "id": 8, "consequencias": [{ "relogio": 90, "fatias": 5 }] }] }))).unwrap();
    let v = n.visao("ana")["historia"]["relogios"].clone();
    assert_eq!(v, json!([{ "nome": "O cerco", "fatias": 6, "cheias": 4 }]));
}

#[test]
fn gravar_mistura_campos_e_remover_leva_as_pecas() {
    let mut n = mesa();
    n.gravar("personagem", 1, mapa_de(json!({ "epiteto": "a Rubra" }))).unwrap();
    assert_eq!(p(&n, 1)["nome"], "Bruna");
    assert!(n.gravar("combate", 0, Map::new()).is_err() && n.gravar("outro", 0, Map::new()).is_err());
    n.colher();
    n.remover("imagem", 40).unwrap();
    assert!(n.doc("peca", 50).is_none() && n.doc("peca", 51).is_none());
    assert_eq!(n.colher().len(), 3);
    assert_eq!(n.arquivos_em_uso(), HashSet::from([300, 301, 310]));
}
