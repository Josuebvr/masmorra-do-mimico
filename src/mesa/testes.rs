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
    g("criatura", 5, json!({ "nome": "Goblin espião", "retrato": 31, "nome_publico": "Goblin", "lado": "Inimigo", "pv": 7, "ca": 13, "iniciativa": 0, "notas": "foge" }));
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
fn montar(personagens: Vec<Id>, criaturas: Vec<(Id, u32)>) -> AcaoCombate {
    AcaoCombate::Montar { nome: "Cripta".into(), encontro: None, personagens, criaturas, sozinho: false, arena: None, clima: None }
}
fn lutando() -> Nucleo {
    let mut n = mesa();
    let acao = montar(vec![1, 2], vec![(5, 2)]);
    n.lutar(acao, &mut seis, 0).unwrap();
    for (id, valor) in [(1, 18), (2, 12), (3, 15), (4, 3)] {
        n.lutar(AcaoCombate::Iniciativa { id, valor: Some(valor) }, &mut seis, 0).unwrap();
    }
    n.lutar(AcaoCombate::Comecar, &mut seis, 0).unwrap();
    n
}
/// A vez passa para este participante, com a ação e o resto inteiros.
fn na_vez(mut n: Nucleo, id: Id) -> Nucleo {
    n.lutar(AcaoCombate::Vez { id }, &mut seis, 0).unwrap();
    n
}
fn sem_regras(n: &mut Nucleo) {
    n.gravar("config", 0, mapa_de(json!({ "regras": false }))).unwrap();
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
    n.gravar("personagem", 1, mapa_de(json!({ "editavel": true }))).unwrap();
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
    assert_eq!(n.agir(ana, 1, AcaoPersonagem::DescansoLongo(Diaria::default()), &mut seis).unwrap_err(), SEM_PERMISSAO);
    assert_eq!(n.agir(ana, 1, AcaoPersonagem::Ficha { ficha: json!({}) }, &mut seis).unwrap_err(), SEM_PERMISSAO);
    // Nem a dona muda a própria vida, as condições ou os usos já gastos.
    for acao in [AcaoPersonagem::Dano { n: 5, critico: false }, AcaoPersonagem::Cura { n: 5 }, AcaoPersonagem::Temporarios { n: 5 }, AcaoPersonagem::Condicao { nome: "Invisível".into() }] {
        assert_eq!(n.agir(ana, 1, acao, &mut seis).unwrap_err(), "so_o_mestre_muda");
    }
    n.agir(ana, 1, AcaoPersonagem::Recurso { nome: "Fúria".into(), gasto: 1 }, &mut seis).unwrap();
    assert_eq!(n.agir(ana, 1, AcaoPersonagem::Recurso { nome: "Fúria".into(), gasto: 0 }, &mut seis).unwrap_err(), "so_o_mestre_muda");
    n.agir(Papel::Mestre, 1, AcaoPersonagem::Recurso { nome: "Fúria".into(), gasto: 0 }, &mut seis).unwrap();
}

#[test]
fn a_peca_anda_na_vez_e_fora_da_nevoa() {
    let mut n = mesa();
    let ana = Papel::Jogador("ana");
    n.sem_mestre = true;
    assert_eq!(n.mover(ana, 50, 0.8, 0.5).unwrap_err(), "na_nevoa", "sem o mestre ninguém explora");
    n.sem_mestre = false;
    let mut desenho = n.doc("imagem", 40).unwrap()["desenho"].clone();
    desenho["segue"] = false.into();
    n.gravar("imagem", 40, mapa_de(json!({ "desenho": desenho }))).unwrap();
    assert_eq!(n.mover(ana, 50, 0.8, 0.5).unwrap_err(), "na_nevoa", "o mestre desligou");
    assert!(n.mover(ana, 50, 0.25, 0.05).is_ok(), "fora de combate anda livre");
    n.gravar("config", 0, mapa_de(json!({ "movimento": "travado" }))).unwrap();
    assert_eq!(n.mover(ana, 50, 0.1, 0.1).unwrap_err(), "movimento_travado");

    let mut n = lutando();
    n.mover(ana, 50, 0.35, 0.05).unwrap();
    assert_eq!(n.combate().unwrap().andou, 4.5);
    assert_eq!(n.visao("ana")["combate"]["andou"], 4.5);
    n.proximo_turno(ana, None, &mut |_| 10).unwrap();
    assert_eq!(n.mover(ana, 50, 0.1, 0.1).unwrap_err(), "fora_da_vez");
    assert_eq!(n.proximo_turno(ana, None, &mut |_| 10).unwrap_err(), SEM_PERMISSAO);
    assert!(n.mover(Papel::Mestre, 50, 0.9, 0.9).is_ok(), "o mestre move sempre");
    // Onde a peça do grupo chega, a névoa some para todos. Coberta de novo, cada um enxerga só a própria.
    assert_eq!(n.visao("caio")["mapa"]["pecas"].as_array().unwrap().len(), 2, "a peça da Ana e o vulto ao alcance dela");
    let mut desenho = n.doc("imagem", 40).unwrap()["desenho"].clone();
    desenho["passos"] = json!([]);
    n.gravar("imagem", 40, mapa_de(json!({ "desenho": desenho }))).unwrap();
    let da = |quem: &str| n.visao(quem)["mapa"]["pecas"].as_array().unwrap().len();
    assert_eq!((da("ana"), da("caio")), (1, 0));
}

#[test]
fn a_nevoa_some_em_volta_de_quem_anda() {
    let mut n = mesa();
    let ana = Papel::Jogador("ana");
    let passos = |n: &Nucleo| n.doc("imagem", 40).unwrap()["desenho"]["passos"].as_array().unwrap().clone();
    let vulto = |n: &Nucleo| json!(n.visao("caio")["mapa"]).to_string().contains("Vulto");
    n.mover(ana, 50, 0.45, 0.45).unwrap();
    assert_eq!(passos(&n).len(), 2);
    assert!(!vulto(&n), "o vulto está longe");
    n.mover(ana, 50, 0.75, 0.45).unwrap();
    n.mover(ana, 50, 0.75, 0.65).unwrap();
    assert_eq!(passos(&n).len(), 2, "a mesma trilha cresce");
    assert!(vulto(&n), "agora está ao alcance");
    // Voltar por onde já passou não muda o desenho.
    let antes = passos(&n);
    n.mover(ana, 50, 0.75, 0.45).unwrap();
    assert_eq!(passos(&n), antes);
    // O que o mestre cobre depois fica coberto até alguém passar de novo.
    let mut desenho = n.doc("imagem", 40).unwrap()["desenho"].clone();
    desenho["passos"].as_array_mut().unwrap().push(json!({ "abre": false, "raio": 2, "pontos": "0.5,0.5" }));
    n.gravar("imagem", 40, mapa_de(json!({ "desenho": desenho }))).unwrap();
    assert!(!vulto(&n));
    n.mover(ana, 50, 0.65, 0.45).unwrap();
    assert_eq!(passos(&n).len(), 4);
    assert!(vulto(&n));
    // Peça que não é do grupo não abre nada.
    n.mover(Papel::Mestre, 51, 0.05, 0.95).unwrap();
    assert_eq!(passos(&n).len(), 4);
    assert!(!vulto(&n));
}

#[test]
fn ordem_rodadas_e_quem_caiu() {
    let mut n = lutando();
    let nomes = |n: &Nucleo| n.visao("ana")["combate"]["lista"].as_array().unwrap().iter().map(|x| texto(x, "nome").to_string()).collect::<Vec<_>>();
    assert_eq!(nomes(&n), ["Bruna", "Goblin 1", "Dario", "Goblin 2"]);
    n.lutar(AcaoCombate::Dano { id: 3, n: 50, critico: false }, &mut seis, 0).unwrap();
    n.proximo_turno(Papel::Mestre, None, &mut |_| 10).unwrap();
    assert_eq!(n.combate().unwrap().vez, 2, "pula o goblin caído");
    n.proximo_turno(Papel::Mestre, None, &mut |_| 10).unwrap();
    n.proximo_turno(Papel::Mestre, None, &mut |_| 10).unwrap();
    assert_eq!((n.combate().unwrap().vez, n.combate().unwrap().rodada), (1, 2));
    // Um oculto não aparece na lista, e a vez dele não deixa rastro.
    n.lutar(AcaoCombate::Oculto { id: 2 }, &mut seis, 0).unwrap();
    n.proximo_turno(Papel::Mestre, None, &mut |_| 10).unwrap();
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
    let f = n.proximo_turno(Papel::Mestre, None, &mut |_| 10).unwrap();
    assert!(f.avisos[0].contains("Cego") && p(&n, 1)["condicoes"] == json!([]));
    n.proximo_turno(Papel::Mestre, None, &mut |_| 10).unwrap();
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
    assert_eq!(n.agir(m, 1, AcaoPersonagem::Cura { n: 10 }, &mut seis).unwrap_err(), "esta_morto", "cura comum não alcança os mortos");
}

#[test]
fn concentracao_pede_teste() {
    let mut n = lutando();
    let ana = Papel::Jogador("ana");
    n.agir(ana, 1, AcaoPersonagem::Condicao { nome: CONCENTRANDO.into() }, &mut seis).unwrap();
    n.agir(Papel::Mestre, 1, AcaoPersonagem::Dano { n: 4, critico: false }, &mut seis).unwrap();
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
    n.agir(Papel::Mestre, 1, AcaoPersonagem::DescansoLongo(Diaria::default()), &mut seis).unwrap();
    assert_eq!(p(&n, 1)["gastos"], json!({}));
}

#[test]
fn encerrar_guarda_no_diario_e_solta_as_pecas() {
    let mut n = lutando();
    n.gravar("peca", 52, mapa_de(json!({ "mapa": 40, "participante": 3, "nome": "Goblin espião 1", "x": 0.2, "y": 0.2, "revelada": true }))).unwrap();
    n.lutar(AcaoCombate::Dano { id: 3, n: 50, critico: false }, &mut seis, 0).unwrap();
    n.lutar(AcaoCombate::Encerrar { xp: None, limpar: false }, &mut seis, 1234).unwrap();
    assert!(n.combate().is_none());
    assert!(texto(n.doc("nota", 1234).unwrap(), "texto").contains("Derrotados: Goblin espião 1"));
    assert_eq!(n.doc("peca", 52).unwrap()["nome"], "Goblin 1", "fica só o nome que os jogadores conheciam");
    assert_eq!((&n.doc("peca", 52).unwrap()["retrato"], &n.doc("peca", 52).unwrap()["lado"]), (&json!(31), &json!("Inimigo")), "a peça continua com o rosto e a cor");
}

#[test]
fn iniciativa_do_jogador_so_antes_da_luta() {
    let mut n = mesa();
    let acao = montar(vec![1], vec![]);
    n.lutar(acao, &mut seis, 0).unwrap();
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

fn premio(partes: Vec<(Id, i64)>) -> Premio {
    Premio { partes, motivo: "Atuação".into(), nota: "segredo do mestre".into(), origem: None }
}

#[test]
fn xp_soma_aparece_so_para_o_dono_e_se_desfaz() {
    let mut n = mesa();
    // Sem nível anotado, vale o do grupo, com o mínimo de XP dele.
    n.gravar("config", 0, mapa_de(json!({ "nivel": 3 }))).unwrap();
    assert_eq!((n.visao("ana")["meus"][0]["nivel"].clone(), n.visao("ana")["meus"][0]["xp"].clone()), (json!(3), json!(900)));
    let f = n.mexer_no_xp(AcaoXp::Dar(premio(vec![(1, 1_800), (2, 50), (99, 10)])), 500).unwrap();
    assert_eq!(f.avisos, ["Bruna já pode subir para o nível 4"]);
    assert_eq!((p(&n, 1)["xp"].clone(), p(&n, 2)["xp"].clone()), (json!(2_700), json!(950)));
    let caio = json!(n.visao("caio")).to_string();
    assert!(caio.contains("950") && caio.contains("Atuação") && !caio.contains("2700") && !caio.contains("segredo do mestre"));
    // Tirar mais do que existe para em zero, e desfazer devolve só o que saiu.
    n.mexer_no_xp(AcaoXp::Dar(premio(vec![(2, -5_000)])), 500).unwrap();
    assert_eq!(p(&n, 2)["xp"], 0);
    n.mexer_no_xp(AcaoXp::Desfazer { id: 501 }, 0).unwrap();
    n.mexer_no_xp(AcaoXp::Desfazer { id: 500 }, 0).unwrap();
    assert_eq!((p(&n, 1)["xp"].clone(), p(&n, 2)["xp"].clone()), (json!(900), json!(900)));
    assert!(p(&n, 1)["ganho"].is_null() && n.doc("xp", 500).is_none());
    assert!(n.mexer_no_xp(AcaoXp::Desfazer { id: 500 }, 0).is_err() && n.mexer_no_xp(AcaoXp::Dar(premio(vec![])), 0).is_err());
}

#[test]
fn subir_de_nivel_precisa_de_xp_e_mexe_na_ficha() {
    let mut n = mesa();
    let subir = |rolar| AcaoPersonagem::SubirNivel { rolar };
    let ana = Papel::Jogador("ana");
    n.gravar("personagem", 1, mapa_de(json!({ "nivel": 4, "xp": 6_499 }))).unwrap();
    n.mudar("personagem", 1, |p| p["ficha"]["linha"] = json!(["Guerreira 4", "Humana"]));
    assert_eq!(n.agir(ana, 1, subir(false), &mut seis).unwrap_err(), "sem_recurso");
    n.mexer_no_xp(AcaoXp::Dar(premio(vec![(1, 1)])), 1).unwrap();
    assert_eq!(n.agir(Papel::Jogador("caio"), 1, subir(false), &mut seis).unwrap_err(), SEM_PERMISSAO);
    n.gravar("config", 0, mapa_de(json!({ "subir_sozinho": false }))).unwrap();
    assert_eq!(n.agir(ana, 1, subir(false), &mut seis).unwrap_err(), SEM_PERMISSAO);
    n.gravar("config", 0, mapa_de(json!({ "subir_sozinho": true }))).unwrap();
    n.agir(ana, 1, subir(false), &mut seis).unwrap();
    // d8 fixo é 5, mais 1 de Constituição.
    let f = p(&n, 1)["ficha"].clone();
    assert_eq!((f["pv"].clone(), f["dv"].clone(), f["prof"].clone(), f["linha"][0].clone()), (json!(26), json!("4d8"), json!(3), json!("Guerreira 5")));
    // O mestre sobe sem XP, e o XP acompanha. Rolando: 6 + 1.
    let r = n.agir(Papel::Mestre, 1, subir(true), &mut seis).unwrap();
    assert_eq!((r.rolagem.unwrap().2.total, p(&n, 1)["ficha"]["pv"].clone(), p(&n, 1)["xp"].clone()), (7, json!(33), json!(14_000)));
    // Duas classes: o nível sobe, e os PV ficam para quem joga acertar.
    n.mudar("personagem", 1, |p| p["ficha"]["dv"] = "4d8+2d6".into());
    n.agir(Papel::Mestre, 1, subir(false), &mut seis).unwrap();
    assert_eq!((p(&n, 1)["nivel"].clone(), p(&n, 1)["ficha"]["pv"].clone()), (json!(7), json!(33)));
    n.gravar("personagem", 1, mapa_de(json!({ "nivel": 20 }))).unwrap();
    assert!(n.agir(Papel::Mestre, 1, subir(false), &mut seis).is_err());
}

#[test]
fn subir_de_nivel_entrega_o_que_a_criacao_guardou() {
    let mut n = mesa();
    let subir = || AcaoPersonagem::SubirNivel { rolar: false };
    n.gravar("personagem", 1, mapa_de(json!({ "nivel": 2 }))).unwrap();
    n.mudar("personagem", 1, |p| {
        p["ficha"] = json!({
            "linha": ["Feiticeiro 2"], "dv": "2d6", "pv": 14, "pvNivel": 1, "ca": 11, "caNota": "Sem armadura", "prof": 2, "atributos": { "CON": 12, "CAR": 16 },
            "caracteristicas": [["Sorte", "x"], ["Nível 3 · Resiliência Dracônica", "y"], ["Nível 3 · Magia de 1º círculo: Detectar Magia", "z"], ["Nível 5 · Voo", "w"]],
            "magia": { "lista": [["Truque", "Luz", ""]] },
            "ataques": [["Sopro de fogo", "", "1d10 fogo", "Cone. Destreza CD 11: metade"]],
        })
    });
    let r = n.agir(Papel::Mestre, 1, subir(), &mut seis).unwrap();
    let f = p(&n, 1)["ficha"].clone();
    // d6 fixo é 4, mais 1 de Constituição, mais 1 por nível, e 3 da resiliência que chegou.
    assert_eq!((f["pv"].clone(), f["pvNivel"].clone(), f["ca"].clone(), f["regras"]["ca"].clone()), (json!(23), json!(2), json!(14), json!("CAR")));
    assert_eq!(f["caracteristicas"], json!([["Sorte", "x"], ["Resiliência Dracônica", "y"], ["Nível 5 · Voo", "w"]]));
    assert_eq!(f["magia"]["lista"][1], json!(["1º", "Detectar Magia", "z"]));
    assert_eq!(f["ataques"][0][2], json!("1d10 fogo"));
    assert!(r.avisos[0].contains("nível 3. Chegou: Resiliência Dracônica, Detectar Magia, Pontos de Feitiçaria: 3"), "{:?}", r.avisos);
    n.agir(Papel::Mestre, 1, subir(), &mut seis).unwrap();
    n.agir(Papel::Mestre, 1, subir(), &mut seis).unwrap();
    let f = p(&n, 1)["ficha"].clone();
    assert_eq!((f["caracteristicas"][2][0].clone(), f["ataques"][0][2].clone(), f["ataques"][0][3].clone()), (json!("Voo"), json!("2d10 fogo"), json!("Cone. Destreza CD 12: metade")));
}

#[test]
fn fim_do_combate_da_o_xp_e_anota() {
    let mut n = lutando();
    let xp = Some(premio(vec![(1, 50), (2, 50)]));
    n.lutar(AcaoCombate::Encerrar { xp, limpar: false }, &mut seis, 1234).unwrap();
    assert_eq!((p(&n, 1)["xp"].clone(), p(&n, 2)["xp"].clone()), (json!(50), json!(50)));
    assert!(n.combate().is_none() && texto(n.doc("nota", 1234).unwrap(), "texto").ends_with("XP: Bruna +50, Dario +50."));
    // O navegador antigo encerra sem falar de XP.
    assert!(serde_json::from_value::<AcaoCombate>(json!({ "acao": "encerrar" })).is_ok());
    let dar = json!({ "acao": "dar", "partes": [[1, 25]], "motivo": "x" });
    assert!(matches!(serde_json::from_value(dar).unwrap(), AcaoXp::Dar(p) if p.partes == [(1, 25)]));
}

#[test]
fn combate_lembra_quem_derrubou_e_quem_saiu() {
    let mut n = lutando();
    // Bruna abre a rodada; o primeiro goblin cai na vez dela, o segundo na vez do primeiro.
    n.lutar(AcaoCombate::Dano { id: 3, n: 50, critico: false }, &mut seis, 0).unwrap();
    assert_eq!(n.combate().unwrap().participantes.iter().find(|p| p.id == 3).unwrap().derrubado_por, Some(1));
    n.lutar(AcaoCombate::Vez { id: 4 }, &mut seis, 0).unwrap();
    n.lutar(AcaoCombate::Dano { id: 4, n: 50, critico: false }, &mut seis, 0).unwrap();
    n.lutar(AcaoCombate::Retirar { id: 3 }, &mut seis, 0).unwrap();
    let k = n.combate().unwrap();
    assert_eq!((k.participantes.iter().find(|p| p.id == 4).unwrap().derrubado_por, k.sairam.len(), k.sairam[0].id), (None, 1, 3));
}

#[test]
fn ataque_acerta_tira_vida_e_nao_conta_a_ca() {
    let mut n = lutando();
    sem_regras(&mut n);
    let ana = Papel::Mestre;
    let golpe = |alvo: Id, bonus: Option<i32>, efeito: &str| Ataque { personagem: Some(1), nome: "Espada".into(), bonus, efeito: efeito.into(), alvos: vec![(alvo, 1.0)], ..Default::default() };
    let pv = |n: &Nucleo, id: Id| n.combate().unwrap().participantes.iter().find(|p| p.id == id).unwrap().ferimento;
    // CA 13: 6 + 6 erra, 6 + 7 acerta.
    let g = n.atacar(ana, golpe(3, Some(6), "1d6"), &mut seis).unwrap();
    assert_eq!((g.rolagens.len(), g.rolagens[0].0.as_str(), pv(&n, 3)), (1, "Espada em Goblin 1: errou", 0));
    assert!(!g.resumo.contains("13"));
    let g = n.atacar(ana, golpe(3, Some(7), "1d4-2 cortante"), &mut seis).unwrap();
    assert_eq!((g.rolagens[1].0.as_str(), pv(&n, 3), g.secreto), ("Espada: 4 de dano em Goblin 1", 4, false));
    // 20 natural dobra os dados e derruba; quem atacou fica marcado mesmo fora da vez.
    n.lutar(AcaoCombate::Vez { id: 4 }, &mut seis, 0).unwrap();
    let g = n.atacar(ana, golpe(3, Some(0), "1d4"), &mut |l| if l == 20 { 20 } else { 2 }).unwrap();
    assert!(g.resumo.contains("crítico") && g.avisos.iter().any(|a| a.contains("caiu")));
    assert_eq!(n.combate().unwrap().participantes.iter().find(|p| p.id == 3).unwrap().derrubado_por, Some(1));
    // Área: um dado só, metade para quem resistiu, e pega personagem também.
    let g = n.atacar(ana, Ataque { alvos: vec![(4, 0.5), (2, 1.0)], ..golpe(4, None, "1d6+1") }, &mut seis).unwrap();
    assert_eq!((g.rolagens.len(), pv(&n, 4), p(&n, 2)["ferimento"].clone()), (1, 3, json!(7)));
    n.atacar(ana, Ataque { cura: true, ..golpe(2, None, "5 PV") }, &mut seis).unwrap();
    assert_eq!(p(&n, 2)["ferimento"], 2);
}

#[test]
fn ataque_respeita_quem_pode_e_quem_se_ve() {
    let mut n = lutando();
    let ataque = |personagem, participante, alvo| Ataque { personagem, participante, nome: "x".into(), efeito: "1d4".into(), alvos: vec![(alvo, 1.0)], ..Default::default() };
    let ana = Papel::Jogador("ana");
    assert_eq!(n.atacar(ana, ataque(Some(2), None, 3), &mut seis).unwrap_err(), SEM_PERMISSAO);
    assert_eq!(n.atacar(ana, ataque(None, Some(3), 4), &mut seis).unwrap_err(), SEM_PERMISSAO);
    assert_eq!(n.atacar(ana, Ataque { alvos: vec![], ..ataque(Some(2), None, 3) }, &mut seis).unwrap_err(), SEM_PERMISSAO);
    n.lutar(AcaoCombate::Oculto { id: 3 }, &mut seis, 0).unwrap();
    assert_eq!(n.atacar(ana, ataque(Some(1), None, 3), &mut seis).unwrap_err(), INEXISTENTE);
    // O mestre ataca com o oculto, e a rolagem fica só com ele.
    let g = n.atacar(Papel::Mestre, ataque(None, Some(3), 1), &mut seis).unwrap();
    assert!(g.secreto && g.como == "Goblin 1");
    assert_eq!(p(&n, 1)["ferimento"], 6);
}

#[test]
fn ninguem_para_em_cima_de_outro() {
    let mut n = lutando();
    let ana = Papel::Jogador("ana");
    n.gravar("peca", 52, mapa_de(json!({ "mapa": 40, "participante": 3, "x": 0.25, "y": 0.05, "revelada": true }))).unwrap();
    assert_eq!(n.mover(ana, 50, 0.25, 0.05).unwrap_err(), "casa_ocupada");
    // Quem ela não vê não a barra: a recusa entregaria o escondido.
    n.gravar("peca", 52, mapa_de(json!({ "revelada": false }))).unwrap();
    n.mover(ana, 50, 0.25, 0.05).unwrap();
    // O mestre põe onde quiser, e quem já estava junto pode sair.
    n.gravar("peca", 52, mapa_de(json!({ "revelada": true }))).unwrap();
    n.mover(ana, 50, 0.15, 0.05).unwrap();
    n.mover(Papel::Mestre, 50, 0.25, 0.05).unwrap();
    // Por cima de quem caiu dá para parar.
    n.mover(ana, 50, 0.15, 0.05).unwrap();
    n.lutar(AcaoCombate::Dano { id: 3, n: 99, critico: false }, &mut seis, 0).unwrap();
    n.mover(ana, 50, 0.25, 0.05).unwrap();
}

#[test]
fn cada_um_anda_so_o_deslocamento() {
    let mut n = lutando();
    let ana = Papel::Jogador("ana");
    n.mudar("personagem", 1, |p| p["ficha"]["desl"] = "3 m".into());
    assert_eq!(n.visao("ana")["combate"]["limite"], 3.0);
    assert_eq!(n.mover(ana, 50, 0.35, 0.05).unwrap_err(), "sem_deslocamento");
    n.mover(ana, 50, 0.25, 0.05).unwrap();
    assert_eq!(n.mover(ana, 50, 0.35, 0.05).unwrap_err(), "sem_deslocamento");
    n.correr(ana, 1).unwrap();
    n.mover(ana, 50, 0.35, 0.05).unwrap();
    assert_eq!(n.combate().unwrap().andou, 4.5);
    n.agir(Papel::Mestre, 1, AcaoPersonagem::Condicao { nome: "Agarrado".into() }, &mut seis).unwrap();
    assert_eq!(n.mover(ana, 50, 0.25, 0.05).unwrap_err(), "sem_deslocamento");
    // O mestre também segue o limite na vez de quem se move, a não ser que o solte.
    assert_eq!(n.mover(Papel::Mestre, 50, 0.9, 0.05).unwrap_err(), "sem_deslocamento");
    n.lutar(AcaoCombate::SemLimite { ligado: true }, &mut seis, 0).unwrap();
    n.mover(Papel::Mestre, 50, 0.9, 0.05).unwrap();
    // A vez seguinte começa do zero, e a criatura tem 9 m se nada estiver escrito.
    n.gravar("peca", 52, mapa_de(json!({ "mapa": 40, "participante": 3, "x": 0.05, "y": 0.95 }))).unwrap();
    n.mover(Papel::Mestre, 52, 0.95, 0.95).unwrap();
    n.proximo_turno(ana, None, &mut |_| 10).unwrap();
    assert_eq!(n.correr(ana, 1).unwrap_err(), SEM_PERMISSAO);
    assert_eq!(n.mover(Papel::Mestre, 52, 0.25, 0.95).unwrap_err(), "sem_deslocamento");
    n.mover(Papel::Mestre, 52, 0.35, 0.95).unwrap();
    n.gravar("config", 0, mapa_de(json!({ "movimento": "livre" }))).unwrap();
    n.mover(Papel::Mestre, 52, 0.95, 0.95).unwrap();
    let m = |t: &str| metros_da_ficha(&json!(t));
    assert_eq!((m("10,5 m, voo 18 m"), m("30 pés"), m("0 m"), m(""), metros_da_ficha(&json!(null))), (10.5, 9.0, 0.0, 9.0, 9.0));
}

#[test]
fn luta_comeca_sozinha_e_poe_todos_no_mapa() {
    let mut n = mesa();
    n.gravar("personagem", 2, mapa_de(json!({ "dono": null }))).unwrap();
    // Uma peça que o mestre já tinha preparado para o goblin é aproveitada.
    n.gravar("peca", 53, mapa_de(json!({ "mapa": 40, "nome": "Goblin 2", "lado": "Inimigo", "x": 0.75, "y": 0.75, "casas": 1, "revelada": false }))).unwrap();
    n.gravar("som", 0, mapa_de(json!({ "musica": { "nome": "Calma", "clima": 8 } }))).unwrap();
    let arena = Some(Arena { mapa: 40, grupo: [0.25, 0.5], inimigos: [0.75, 0.5] });
    let AcaoCombate::Montar { nome, encontro, personagens, criaturas, .. } = montar(vec![1, 2], vec![(5, 3)]) else { unreachable!() };
    n.lutar(AcaoCombate::Montar { nome, encontro, personagens, criaturas, sozinho: true, arena, clima: Some(9) }, &mut seis, 0).unwrap();
    n.mudar("som", 0, |s| s["musica"] = json!({ "nome": "Tambores", "clima": 9 }));
    // Só falta quem tem jogador.
    let k = n.combate().unwrap();
    assert_eq!(k.participantes.iter().map(|p| p.iniciativa.is_some()).collect::<Vec<_>>(), [false, true, true, true, true]);
    assert_eq!(k.rodada, 0);
    let do_mapa: Vec<Value> = n.todos("peca").filter(|(_, p)| p["mapa"] == 40).map(|(_, p)| p.clone()).collect();
    for id in 3..=5 {
        assert_eq!(do_mapa.iter().filter(|p| p["participante"] == id).count(), 1);
    }
    assert_eq!((do_mapa.iter().filter(|p| p["personagem"] == 1).count(), do_mapa.iter().filter(|p| p["personagem"] == 2).count()), (1, 1));
    assert_eq!((n.doc("peca", 53).unwrap()["participante"].clone(), n.doc("peca", 53).unwrap()["revelada"].clone()), (json!(3), json!(true)));
    for (i, a) in do_mapa.iter().enumerate() {
        assert!(do_mapa[i + 1..].iter().all(|b| (numero(a, "x") - numero(b, "x")).abs() > 0.09 || (numero(a, "y") - numero(b, "y")).abs() > 0.09), "duas peças na mesma casa");
    }
    // A última iniciativa abre a rodada 1.
    n.agir(Papel::Jogador("ana"), 1, AcaoPersonagem::Iniciativa { modo: Modo::Normal }, &mut seis).unwrap();
    assert_eq!(n.combate().unwrap().rodada, 1);
    // Quem chega depois já entra na ordem.
    n.lutar(AcaoCombate::Incluir { criatura: 5, n: 1 }, &mut seis, 0).unwrap();
    assert!(n.combate().unwrap().participantes.iter().all(|p| p.iniciativa.is_some()));
    assert_eq!(n.todos("peca").filter(|(_, p)| !p["participante"].is_null()).count(), 4);
    // No fim, o derrotado sai do mapa, os outros ficam e a música de antes volta.
    n.lutar(AcaoCombate::Dano { id: 3, n: 50, critico: false }, &mut seis, 0).unwrap();
    n.lutar(AcaoCombate::Encerrar { xp: None, limpar: true }, &mut seis, 77).unwrap();
    assert!(n.doc("peca", 53).is_none());
    assert_eq!(n.todos("peca").filter(|(_, p)| p["criatura"] == 5).count(), 3);
    assert_eq!((n.doc("som", 0).unwrap()["musica"]["nome"].clone(), n.doc("som", 0).unwrap()["musica"]["inicio"].clone()), (json!("Calma"), json!(77)));
}

#[test]
fn mestre_pode_rolar_por_quem_demora() {
    let mut n = mesa();
    n.lutar(montar(vec![1, 2], vec![(5, 1)]), &mut seis, 0).unwrap();
    n.lutar(AcaoCombate::RolarInimigos { todos: false }, &mut seis, 0).unwrap();
    assert_eq!(n.combate().unwrap().participantes.iter().filter(|p| p.iniciativa.is_none()).count(), 2);
    n.lutar(AcaoCombate::RolarInimigos { todos: true }, &mut seis, 0).unwrap();
    // DES 14 soma 2. Sem "sozinho", quem abre a rodada é o mestre.
    let k = n.combate().unwrap();
    assert_eq!((k.participantes.iter().find(|p| p.personagem == Some(1)).unwrap().iniciativa, k.rodada), (Some(8), 0));
}

#[test]
fn jogador_cria_o_proprio_personagem() {
    let mut n = mesa();
    let novo = |nome: &str| NovoPersonagem { nome: nome.into(), epiteto: "a Breve".into(), cor: "#ff00aa".into(), ficha: json!({ "pv": 12, "ca": 15 }) };
    assert_eq!(n.criar_personagem("ana", novo("Outra"), 5).unwrap_err(), SEM_PERMISSAO);
    assert_eq!(n.visao("davi")["config"]["criar_personagem"], true);
    assert_eq!(n.criar_personagem("davi", novo("  "), 5).unwrap_err(), "pedido_invalido");
    n.gravar("config", 0, mapa_de(json!({ "nivel": 3, "criar_personagem": false }))).unwrap();
    assert_eq!(n.criar_personagem("davi", novo("Lia"), 5).unwrap_err(), SEM_PERMISSAO);
    n.gravar("config", 0, mapa_de(json!({ "criar_personagem": true }))).unwrap();
    n.criar_personagem("davi", novo("Lia"), 5).unwrap();
    let lia = p(&n, 5000);
    assert_eq!((texto(lia, "dono"), texto(lia, "nome"), lia["nivel"].clone(), lia["editavel"].clone()), ("davi", "Lia", json!(3), json!(false)));
    assert_eq!(n.criar_personagem("davi", novo("Mais uma"), 6).unwrap_err(), SEM_PERMISSAO);
    assert_eq!(n.visao("davi")["meus"][0]["nome"], "Lia");
    // Se ela morrer, dá para criar outra.
    n.mudar("personagem", 5000, |p| p["falhas"] = 3.into());
    assert!(n.pode_criar_personagem("davi"));
}

#[test]
fn golpe_sem_alvo_so_o_mestre_rola() {
    let mut n = mesa();
    let golpe = |bonus| Ataque { personagem: Some(1), nome: "Espada".into(), bonus, efeito: "1d6+1".into(), ..Default::default() };
    let nada = &mut |_| panic!("não era para rolar");
    assert_eq!(n.atacar(Papel::Jogador("ana"), golpe(Some(5)), nada).unwrap_err(), "sem_alvo");
    let mut luta = lutando();
    assert_eq!(luta.atacar(Papel::Jogador("ana"), golpe(Some(5)), nada).unwrap_err(), "sem_alvo");
    let g = n.atacar(Papel::Mestre, golpe(Some(5)), &mut seis).unwrap();
    assert_eq!(g.rolagens.iter().map(|r| r.1.total).collect::<Vec<_>>(), [11, 7]);
    let g = n.atacar(Papel::Mestre, golpe(Some(5)), &mut |l| l).unwrap();
    assert_eq!((g.rolagens[0].0.as_str(), g.rolagens[1].1.total), ("Espada: crítico!", 13));
    assert_eq!(n.atacar(Papel::Jogador("caio"), golpe(None), &mut seis).unwrap_err(), SEM_PERMISSAO);
}

#[test]
fn cura_fora_da_luta_vale_na_hora() {
    let mut n = mesa();
    n.mudar("personagem", 2, |p| p["ferimento"] = 9.into());
    let pocao = |personagem, cura| Ataque { personagem: Some(personagem), nome: "Poção de cura".into(), efeito: "90d4+2".into(), cura, recebe: Some(2), item: Some("2 poções de cura".into()), ..Default::default() };
    // Sem a poção na bolsa, não há o que beber.
    assert_eq!(n.atacar(Papel::Jogador("ana"), pocao(1, true), &mut |_| 1).unwrap_err(), "cura_sem_fonte");
    n.mudar("personagem", 1, |p| p["ficha"]["equipamento"] = json!(["2 poções de cura"]));
    let g = n.atacar(Papel::Jogador("ana"), pocao(1, true), &mut |_| 1).unwrap();
    assert!(g.rolagens[0].0.contains("4 PV recuperados"), "{g:?}");
    assert_eq!(p(&n, 1)["ficha"]["equipamento"], json!(["Poção de cura"]), "gasta uma, e vale o que a poção cura");
    assert_eq!(n.doc("personagem", 2).unwrap()["ferimento"], 5);
    // Sem dizer que é cura, ninguém ganha vida; e só o dono do personagem faz o gesto.
    assert_eq!(n.atacar(Papel::Jogador("ana"), pocao(1, false), &mut |_| 1).unwrap_err(), "sem_alvo");
    assert!(n.atacar(Papel::Jogador("caio"), pocao(1, true), &mut |_| 1).is_err());
    assert_eq!(n.doc("personagem", 2).unwrap()["ferimento"], 5);
}

#[test]
fn peca_diz_quem_e_na_luta() {
    let mut n = lutando();
    n.gravar("peca", 52, mapa_de(json!({ "mapa": 40, "participante": 3, "x": 0.15, "y": 0.15, "casas": 1, "revelada": true }))).unwrap();
    let v = n.visao("ana");
    let alvos: Vec<Value> = v["mapa"]["pecas"].as_array().unwrap().iter().map(|p| p["alvo"].clone()).collect();
    assert!(alvos.contains(&json!(3)) && alvos.contains(&json!(1)), "{alvos:?}");
}

#[test]
fn jogador_que_salva_a_ficha_nao_apaga_o_item_escondido() {
    let mut n = mesa();
    n.gravar("personagem", 1, mapa_de(json!({ "editavel": true }))).unwrap();
    let salvar = |n: &mut Nucleo, ficha| n.agir(Papel::Jogador("ana"), 1, AcaoPersonagem::Ficha { ficha }, &mut seis).unwrap();
    salvar(&mut n, json!({ "pv": 25 }));
    assert_eq!((p(&n, 1)["ficha"]["pv"].clone(), p(&n, 1)["ficha"]["artefato"]["nome"].clone()), (json!(25), json!("Relíquia")));
    // Depois da entrega, a ficha dele já traz o item e vale como veio.
    n.gravar("personagem", 1, mapa_de(json!({ "carta": { "entregue": true } }))).unwrap();
    salvar(&mut n, json!({ "pv": 25, "artefato": { "nome": "Relíquia", "efeito": "brilha" } }));
    assert_eq!(p(&n, 1)["ficha"]["artefato"]["efeito"], "brilha");
}

#[test]
fn luta_abre_quando_sai_quem_faltava_rolar() {
    let comecar = || {
        let mut n = mesa();
        let AcaoCombate::Montar { nome, encontro, personagens, criaturas, arena, clima, .. } = montar(vec![1, 2], vec![(5, 1)]) else { unreachable!() };
        n.lutar(AcaoCombate::Montar { nome, encontro, personagens, criaturas, sozinho: true, arena, clima }, &mut seis, 0).unwrap();
        n.agir(Papel::Jogador("ana"), 1, AcaoPersonagem::Iniciativa { modo: Modo::Normal }, &mut seis).unwrap();
        assert_eq!(n.combate().unwrap().rodada, 0);
        n
    };
    let mut n = comecar();
    let id = n.combate().unwrap().do_personagem(2).unwrap().id;
    n.lutar(AcaoCombate::Retirar { id }, &mut seis, 0).unwrap();
    assert_eq!(n.combate().unwrap().rodada, 1);
    let mut n = comecar();
    n.remover("personagem", 2).unwrap();
    assert_eq!(n.combate().unwrap().rodada, 1);
}

#[test]
fn reforco_nao_desfaz_a_ordem_do_mestre() {
    let mut n = lutando();
    let mut k = n.combate().unwrap();
    k.sozinho = true;
    n.guardar_combate(Some(k));
    n.lutar(AcaoCombate::Ordem { id: 1, passo: 1 }, &mut seis, 0).unwrap();
    let ordem = |n: &Nucleo| n.combate().unwrap().participantes.iter().map(|p| p.id).collect::<Vec<_>>();
    assert_eq!(ordem(&n), [3, 1, 2, 4]);
    n.lutar(AcaoCombate::Incluir { criatura: 5, n: 1 }, &mut seis, 0).unwrap();
    assert_eq!(ordem(&n), [3, 1, 2, 5, 4]);
}

#[test]
fn peca_grande_conta_casas_inteiras() {
    let g = Desenho::de(&json!({ "grade": { "ligada": true, "casas": 30, "x": 0, "y": 0 } })).grade;
    for i in 1..29 {
        let (a, b) = ([i as f64 / 30.0, 0.5], [(i + 1) as f64 / 30.0, 0.5]);
        assert_eq!(g.metros(a, b, 1.0), 1.5, "casa {i}");
    }
}

#[test]
fn bolsa_guarda_dinheiro_e_itens() {
    let mut n = mesa();
    let ana = Papel::Jogador("ana");
    let bolsa = |por: &[&str], tirar: &[&str], cobre| {
        let nomes = |l: &[&str]| l.iter().map(|t| t.to_string()).collect();
        AcaoPersonagem::Bolsa { por: nomes(por), tirar: nomes(tirar), cobre, anunciar: true }
    };
    n.mudar("personagem", 1, |p| {
        p["ficha"]["equipamento"] = json!(["4 machadinhas", "Corda", "15 PO", "2 PO, 5 PP"]);
    });
    // O dinheiro escrito no equipamento vira número, e a quantidade muda no mesmo lugar.
    let f = n.agir(ana, 1, bolsa(&["3 machadinhas"], &["4 machadinhas"], -50), &mut seis).unwrap();
    assert!(f.noticia.is_none() && p(&n, 1)["achado"].is_null());
    assert_eq!((p(&n, 1)["ficha"]["equipamento"].clone(), p(&n, 1)["dinheiro"].clone()), (json!(["3 machadinhas", "Corda"]), json!(1_700)));
    // Sem dinheiro ou sem o item, nada muda.
    assert_eq!(n.agir(Papel::Mestre, 1, bolsa(&["Rubi"], &[], -1_701), &mut seis).unwrap_err(), "sem_dinheiro");
    assert_eq!(n.agir(ana, 1, bolsa(&[], &["Rubi"], 0), &mut seis).unwrap_err(), "sem_recurso");
    assert_eq!(n.agir(ana, 1, bolsa(&[], &[], 0), &mut seis).unwrap_err(), "pedido_invalido");
    assert_eq!(n.agir(Papel::Jogador("caio"), 1, bolsa(&["Rubi"], &[], 0), &mut seis).unwrap_err(), SEM_PERMISSAO);
    assert_eq!(p(&n, 1)["dinheiro"], 1_700);
    // O que o mestre entrega chega só ao dono, e a mesa fica sabendo.
    let f = n.agir(Papel::Mestre, 1, bolsa(&["Espada longa +1"], &[], 3_521), &mut seis).unwrap();
    assert_eq!(f.noticia.unwrap(), "Bruna recebeu 35 PO, 2 PP, 1 PC, Espada longa +1");
    let v = n.visao("ana")["meus"][0].clone();
    assert_eq!((v["dinheiro"].clone(), v["achado"]["n"].clone(), v["ficha"]["equipamento"][2].clone()), (json!(5_221), json!(1), json!("Espada longa +1")));
    assert!(!json!(n.visao("caio")).to_string().contains("Espada longa +1"));
    assert_eq!(n.agir(Papel::Mestre, 1, bolsa(&["Pedra"; 200], &[], 0), &mut seis).unwrap_err(), "bolsa_cheia");
    // Quem joga gasta e usa, mas não se dá coisas, nem trocando uma por outra.
    assert_eq!(n.agir(ana, 1, bolsa(&[], &[], 100), &mut seis).unwrap_err(), "so_o_mestre_da");
    assert_eq!(n.agir(ana, 1, bolsa(&["Rubi"], &[], 0), &mut seis).unwrap_err(), "so_o_mestre_da");
    assert_eq!(n.agir(ana, 1, bolsa(&["Rubi"], &["Corda"], 0), &mut seis).unwrap_err(), "so_o_mestre_da");
    assert_eq!(n.agir(ana, 1, bolsa(&[], &["Corda"], 900), &mut seis).unwrap_err(), "so_na_loja");
    n.agir(ana, 1, bolsa(&["2 machadinhas"], &["3 machadinhas"], -21), &mut seis).unwrap();
    assert_eq!(p(&n, 1)["dinheiro"], 5_200);
}

#[test]
fn loja_vende_so_o_que_tem_a_quem_pode_pagar() {
    let mut n = mesa();
    let ana = Papel::Jogador("ana");
    let compra = |item, quantos, preco| AcaoPersonagem::Comprar { loja: 90, item, quantos, preco };
    n.gravar("item", 80, mapa_de(json!({ "nome": "Lâmina do Rio", "raridade": "raro", "texto": "Corta névoa." }))).unwrap();
    n.gravar("item", 81, mapa_de(json!({ "nome": "Coroa Rachada", "texto": "segredo" }))).unwrap();
    n.gravar("loja", 90, mapa_de(json!({ "nome": "Tenda da Nira", "notas": "é espiã", "compra": 0.5, "itens": [
        { "k": 1, "id": "potion-of-healing", "nome": "Poção de cura", "plural": "poções de cura", "preco": 5_000, "qtd": 3 },
        { "k": 2, "id": "arrows", "nome": "Flecha", "plural": "flechas", "lote": 20, "preco": 100, "qtd": null },
        { "k": 3, "id": "meu-80", "nome": "Lâmina do Rio", "preco": 400_000, "qtd": 1, "valor": 9 },
    ] }))).unwrap();
    n.mudar("personagem", 1, |p| (p["ficha"]["equipamento"], p["dinheiro"]) = (json!(["Poção de cura", "7 flechas"]), 15_300.into()));
    // Fora da tela, ninguém vê nem compra.
    assert_eq!(n.agir(ana, 1, compra(1, 1, 5_000), &mut seis).unwrap_err(), "loja_fechada");
    assert!(!json!(n.visao("ana")).to_string().contains("Lâmina do Rio"));
    n.gravar("palco", 0, mapa_de(json!({ "modo": "loja", "loja": 90 }))).unwrap();
    let v = n.visao("ana");
    assert_eq!((v["palco"]["loja"]["nome"].clone(), v["palco"]["loja"]["itens"][0]["qtd"].clone(), v["itens"][0]["nome"].clone()), (json!("Tenda da Nira"), json!(3), json!("Lâmina do Rio")));
    let tudo = json!(v).to_string();
    assert!(!tudo.contains("espiã") && !tudo.contains("Coroa Rachada") && !tudo.contains("valor"));
    // Preço velho, estoque, moedas e dono errado: nada muda.
    for (quem, item, quantos, preco, erro) in [(ana, 1, 1, 10, "preco_mudou"), (ana, 1, 4, 5_000, "sem_estoque"), (ana, 1, 0, 5_000, "pedido_invalido"), (ana, 3, 1, 400_000, "sem_dinheiro"), (Papel::Jogador("caio"), 1, 1, 5_000, SEM_PERMISSAO)] {
        assert_eq!(n.agir(quem, 1, compra(item, quantos, preco), &mut seis).unwrap_err(), erro);
    }
    assert_eq!((p(&n, 1)["dinheiro"].clone(), n.doc("loja", 90).unwrap()["itens"][0]["qtd"].clone()), (json!(15_300), json!(3)));
    let f = n.agir(ana, 1, compra(1, 3, 5_000), &mut seis).unwrap();
    assert_eq!(f.noticia.unwrap(), "Bruna comprou 3 poções de cura por 150 PO em Tenda da Nira");
    n.agir(ana, 1, compra(2, 2, 100), &mut seis).unwrap();
    assert_eq!((p(&n, 1)["dinheiro"].clone(), p(&n, 1)["ficha"]["equipamento"].clone()), (json!(100), json!(["4 poções de cura", "47 flechas"])));
    assert_eq!(n.agir(ana, 1, compra(1, 1, 5_000), &mut seis).unwrap_err(), "sem_estoque");
    // Vender ao mercador avisa a mesa. Quem leva o item do mestre continua podendo ler o que ele faz.
    let venda = AcaoPersonagem::Bolsa { por: vec!["3 poções de cura".into()], tirar: vec!["4 poções de cura".into()], cobre: 2_500, anunciar: false };
    assert_eq!(n.agir(ana, 1, venda, &mut seis).unwrap().noticia.unwrap(), "Bruna vendeu 1 de 4 poções de cura por 25 PO em Tenda da Nira");
    n.mudar("personagem", 1, |p| p["dinheiro"] = 400_000.into());
    n.agir(ana, 1, compra(3, 1, 400_000), &mut seis).unwrap();
    n.gravar("palco", 0, mapa_de(json!({ "modo": "nada" }))).unwrap();
    assert_eq!(n.visao("ana")["itens"][0]["texto"], "Corta névoa.");
    assert_eq!(n.visao("caio")["itens"], json!([]));
}

fn bau(n: &mut Nucleo, id: Id, v: Value) {
    n.gravar("bau", id, mapa_de(json!({ "mapa": 40, "tipo": "bau", "x": 0.15, "y": 0.05, "larg": 1, "alt": 1 }))).unwrap();
    n.gravar("bau", id, mapa_de(v)).unwrap();
}
fn abrir(n: &mut Nucleo, quem: Papel, id: Id, bau: Id) -> Resposta {
    n.agir(quem, id, AcaoPersonagem::Abrir { bau }, &mut seis)
}

#[test]
fn bau_entrega_o_que_tem_uma_vez_so() {
    let mut n = mesa();
    let ana = Papel::Jogador("ana");
    n.mudar("personagem", 1, |p| p["ficha"]["equipamento"] = json!(["Corda", "2 pães", "3 PO"]));
    bau(&mut n, 90, json!({ "cobre": 1250, "itens": [{ "nome": "Pão", "plural": "pães", "n": 3 }, { "nome": "Rubi estrelado", "n": 1 }] }));
    let v = json!(n.visao("ana")).to_string();
    assert!(!v.contains("Rubi") && !v.contains("1250"), "{v}");
    assert_eq!(n.visao("ana")["mapa"]["baus"], json!([{ "id": 90, "tipo": "bau", "x": 0.15, "y": 0.05, "larg": 1, "alt": 1, "solto": null, "aberto": false, "trancado": false, "falhas": 0, "arrombado": false }]));
    assert_eq!(abrir(&mut n, Papel::Jogador("caio"), 1, 90).unwrap_err(), SEM_PERMISSAO);
    assert_eq!(abrir(&mut n, ana, 1, 90).unwrap().noticia.unwrap(), "Bruna achou no baú: 12 PO, 5 PP, 3 pães, Rubi estrelado");
    assert_eq!(p(&n, 1)["ficha"]["equipamento"], json!(["Corda", "5 pães", "Rubi estrelado"]));
    assert_eq!(p(&n, 1)["dinheiro"], 1550);
    assert_eq!(p(&n, 1)["achado"]["lista"].as_array().unwrap().len(), 3);
    assert_eq!(abrir(&mut n, ana, 1, 90).unwrap_err(), "ja_aberto");
    assert_eq!(n.visao("ana")["mapa"]["baus"][0]["aberto"], true);
    n.remover("imagem", 40).unwrap();
    assert!(n.doc("bau", 90).is_none());
}

#[test]
fn bau_so_abre_de_perto_e_a_vista() {
    let mut n = mesa();
    let ana = Papel::Jogador("ana");
    bau(&mut n, 90, json!({ "x": 0.45, "y": 0.45 }));
    bau(&mut n, 91, json!({ "x": 0.95 }));
    bau(&mut n, 92, json!({ "oculto": true }));
    bau(&mut n, 93, json!({ "trancado": true }));
    assert_eq!(abrir(&mut n, ana, 1, 90).unwrap_err(), "longe");
    assert_eq!(abrir(&mut n, ana, 1, 91).unwrap_err(), INEXISTENTE, "está na névoa");
    assert_eq!(abrir(&mut n, ana, 1, 92).unwrap_err(), INEXISTENTE);
    assert_eq!(n.visao("ana")["mapa"]["baus"][1]["trancado"], false, "ainda ninguém tentou");
    abrir(&mut n, ana, 1, 93).unwrap();
    assert_eq!((&n.visao("ana")["mapa"]["baus"][1]["trancado"], &n.doc("bau", 93).unwrap()["trancado"]), (&json!(true), &json!(true)));
    assert_eq!(n.visao("ana")["mapa"]["baus"].as_array().unwrap().len(), 2);
    assert_eq!(abrir(&mut n, Papel::Jogador("caio"), 2, 93).unwrap_err(), "sem_peca");
    // O mestre entrega de onde quiser, e vazio também conta.
    assert_eq!(abrir(&mut n, Papel::Mestre, 2, 93).unwrap().noticia.unwrap(), "Dario procurou no baú e não achou nada");
    n.mudar("personagem", 1, |p| p["ferimento"] = 20.into());
    assert_eq!(abrir(&mut n, ana, 1, 90).unwrap_err(), "caido");
    let mut luta = lutando();
    bau(&mut luta, 90, json!({}));
    luta.lutar(AcaoCombate::Proximo { vez: None }, &mut seis, 0).unwrap();
    assert_eq!(abrir(&mut luta, ana, 1, 90).unwrap_err(), "fora_da_vez");
}

#[test]
fn dois_descansos_curtos_por_longo() {
    let mut n = mesa();
    let ana = Papel::Jogador("ana");
    let curto = |n: &mut Nucleo| n.agir(Papel::Mestre, 1, AcaoPersonagem::DescansoCurto, &mut seis).map(|f| f.rolagem.map(|r| (r.2.total, r.2.detalhe)));
    // Com a vida cheia, nenhum dado se gasta.
    assert_eq!(curto(&mut n).unwrap(), None);
    assert_eq!(p(&n, 1)["dados_gastos"], Value::Null);
    n.mudar("personagem", 1, |p| p["ferimento"] = 10.into());
    assert_eq!(n.agir(ana, 1, AcaoPersonagem::DadoDeVida, &mut seis).unwrap_err(), "so_no_descanso");
    // Faltam 10 PV e cada dado dá 6 + 1: dois bastam, e o terceiro fica guardado.
    assert_eq!(curto(&mut n).unwrap(), Some((14, "2d8 [6, 6] + 2".into())));
    assert_eq!((&p(&n, 1)["ferimento"], &p(&n, 1)["dados_gastos"]), (&json!(0), &json!(2)));
    assert_eq!(curto(&mut n).unwrap_err(), "sem_descanso_curto");
    n.agir(Papel::Mestre, 1, AcaoPersonagem::DescansoLongo(Diaria::default()), &mut seis).unwrap();
    assert_eq!(p(&n, 1)["dados_gastos"], 0);
    curto(&mut n).unwrap();
}

#[test]
fn dados_de_vida_de_duas_classes_e_minimo() {
    let mut n = mesa();
    n.mudar("personagem", 1, |p| {
        p["ferimento"] = 19.into();
        p["dados_gastos"] = 1.into();
        p["ficha"]["dv"] = "2d8 + 1d6".into();
        p["ficha"]["atributos"]["CON"] = 6.into();
        p["ficha"]["caracteristicas"] = json!([["Mesa Farta", "come bem"]]);
    });
    let mut um = |_: u32| 1;
    let r = n.agir(Papel::Mestre, 1, AcaoPersonagem::DescansoCurto, &mut um).unwrap().rolagem.unwrap().2;
    assert_eq!((r.total, r.detalhe.as_str()), (4, "1d8 [1] + 1d6 [1] − 4, mínimo 1 por dado + 2 da Mesa Farta"));
    assert_eq!((&p(&n, 1)["ferimento"], &p(&n, 1)["dados_gastos"]), (&json!(15), &json!(3)));
    // Sem dados sobrando, o descanso vale do mesmo jeito.
    assert!(n.agir(Papel::Mestre, 1, AcaoPersonagem::DescansoCurto, &mut um).unwrap().rolagem.is_none());
    assert_eq!(n.agir(Papel::Mestre, 1, AcaoPersonagem::DadoDeVida, &mut um).unwrap_err(), "sem_recurso");
}

#[test]
fn descanso_longo_gasta_comida_e_a_falta_cansa() {
    let mut n = mesa();
    n.mudar("personagem", 1, |p| p["ficha"]["equipamento"] = json!(["3 pães", "Corda", "2 PO"]));
    let longo = |n: &mut Nucleo, d| n.agir(Papel::Mestre, 1, AcaoPersonagem::DescansoLongo(d), &mut seis);
    let gasta = |pago: i64| Diaria { tirar: vec!["3 pães".into()], por: vec!["2 pães".into()], custo: pago, ..Default::default() };
    assert_eq!(longo(&mut n, gasta(500)).unwrap_err(), "sem_dinheiro");
    longo(&mut n, gasta(60)).unwrap();
    assert_eq!((&p(&n, 1)["ficha"]["equipamento"], &p(&n, 1)["dinheiro"]), (&json!(["2 pães", "Corda"]), &json!(140)));
    let jejum = |bebeu| Diaria { comeu: false, bebeu, ..Default::default() };
    for _ in 0..4 {
        longo(&mut n, jejum(true)).unwrap();
    }
    assert_eq!((&p(&n, 1)["fome"], &p(&n, 1)["exaustao"]), (&json!(4), &json!(0)));
    longo(&mut n, jejum(true)).unwrap();
    longo(&mut n, jejum(false)).unwrap();
    assert_eq!((&p(&n, 1)["exaustao"], &p(&n, 1)["condicoes"]), (&json!(3), &json!(["Exausto"])));
    longo(&mut n, Diaria::default()).unwrap();
    assert_eq!((&p(&n, 1)["exaustao"], &p(&n, 1)["fome"]), (&json!(2), &json!(0)));
    // Dois níveis: menos 4 no d20.
    let r = n.agir(Papel::Jogador("ana"), 1, AcaoPersonagem::Iniciativa { modo: Modo::Normal }, &mut seis).unwrap().rolagem.unwrap().2;
    assert_eq!(r.total, 6 + 2 - 4);
    let f = n.agir(Papel::Mestre, 1, AcaoPersonagem::Exaustao { n: 6 }, &mut seis).unwrap();
    assert_eq!(f.avisos, ["Bruna morreu de exaustão"]);
    n.agir(Papel::Mestre, 1, AcaoPersonagem::Reviver, &mut seis).unwrap();
    assert_eq!((&p(&n, 1)["falhas"], &p(&n, 1)["exaustao"]), (&json!(0), &json!(5)));
    n.agir(Papel::Mestre, 1, AcaoPersonagem::Condicao { nome: "Exausto".into() }, &mut seis).unwrap();
    assert_eq!((&p(&n, 1)["condicoes"], &p(&n, 1)["exaustao"]), (&json!([]), &json!(0)));
}

fn destrancar(n: &mut Nucleo, quem: Papel, id: Id, bau: Id, jeito: Jeito, natural: u32) -> Resposta {
    n.agir(quem, id, AcaoPersonagem::Destrancar { bau, jeito, modo: Modo::Normal }, &mut |_| natural)
}

#[test]
fn trancado_abre_com_ferramentas_ou_na_forca() {
    let mut n = mesa();
    let ana = Papel::Jogador("ana");
    bau(&mut n, 90, json!({ "trancado": true, "cobre": 500 }));
    assert_eq!(destrancar(&mut n, ana, 1, 90, Jeito::Ferramentas, 20).unwrap_err(), "sem_ferramentas");
    // DES 14 (+2), sem treino: 12 não passa na CD 15, e 13 passa.
    n.mudar("personagem", 1, |p| p["ficha"]["equipamento"] = json!(["Ferramentas de ladrão"]));
    let f = destrancar(&mut n, ana, 1, 90, Jeito::Ferramentas, 12).unwrap();
    assert_eq!((f.rolagem.unwrap().1.as_str(), &n.visao("ana")["mapa"]["baus"][0]["falhas"]), ("Destrancar o baú: não cedeu", &json!(1)));
    let f = destrancar(&mut n, ana, 1, 90, Jeito::Ferramentas, 13).unwrap();
    assert_eq!((f.rolagem.unwrap().1.as_str(), f.noticia.is_some(), &p(&n, 1)["dinheiro"]), ("Destrancar o baú: conseguiu", true, &json!(500)));
    // Treino na ferramenta e na perícia: soma a proficiência uma vez e rola com vantagem.
    n.mudar("personagem", 1, |p| (p["ficha"]["pericias"], p["ficha"]["proficiencias"]) = (json!(["Prestidigitação"]), "ferramentas de ladrão".into()));
    bau(&mut n, 91, json!({ "trancado": true }));
    let r = destrancar(&mut n, ana, 1, 91, Jeito::Ferramentas, 10).unwrap().rolagem.unwrap().2;
    assert_eq!((r.total, r.detalhe.as_str()), (14, "d20 [10, descarta 10] + 4"));
    // Na força a CD sobe 5, e o que não cede nem rola.
    let f = destrancar(&mut n, ana, 1, 91, Jeito::Forca, 19).unwrap();
    assert_eq!(f.rolagem.unwrap().1, "Arrombar o baú: não cedeu");
    destrancar(&mut n, ana, 1, 91, Jeito::Forca, 20).unwrap();
    assert_eq!(n.doc("bau", 91).unwrap()["aberto"], true);
    bau(&mut n, 92, json!({ "trancado": true, "cd": 99 }));
    assert_eq!(destrancar(&mut n, ana, 1, 92, Jeito::Forca, 20).unwrap_err(), "nao_cede");
}

#[test]
fn na_luta_uma_tentativa_por_turno() {
    let mut n = lutando();
    let ana = Papel::Jogador("ana");
    bau(&mut n, 90, json!({ "trancado": true }));
    if n.combate().unwrap().personagem_da_vez() != Some(1) {
        let k = n.combate().unwrap();
        let vez = k.participantes.iter().find(|x| x.personagem == Some(1)).unwrap().id;
        n.lutar(AcaoCombate::Vez { id: vez }, &mut seis, 0).unwrap();
    }
    destrancar(&mut n, ana, 1, 90, Jeito::Forca, 2).unwrap();
    assert_eq!(destrancar(&mut n, ana, 1, 90, Jeito::Forca, 20).unwrap_err(), "ja_tentou");
}

#[test]
fn porta_fechada_segura_quem_anda() {
    let mut n = mesa();
    let ana = Papel::Jogador("ana");
    // Entre a primeira casa e a segunda, na linha de cima. A peça de Bruna está em 0,05 0,05.
    bau(&mut n, 90, json!({ "tipo": "porta", "x": 0.1, "y": 0.05, "larg": 0.5, "alt": 1 }));
    assert_eq!(n.mover(ana, 50, 0.25, 0.05).unwrap_err(), "porta_fechada");
    n.mover(ana, 50, 0.05, 0.15).unwrap();
    n.mover(ana, 50, 0.25, 0.15).unwrap();
    n.mover(ana, 50, 0.15, 0.05).unwrap();
    assert_eq!(n.mover(ana, 50, 0.05, 0.05).unwrap_err(), "porta_fechada");
    assert!(abrir(&mut n, ana, 1, 90).unwrap().noticia.is_none());
    n.mover(ana, 50, 0.05, 0.05).unwrap();
    // Fecha de novo, menos depois de arrombada.
    abrir(&mut n, ana, 1, 90).unwrap();
    assert_eq!(n.doc("bau", 90).unwrap()["aberto"], false);
    n.mudar("bau", 90, |b| b["trancado"] = true.into());
    destrancar(&mut n, ana, 1, 90, Jeito::Forca, 20).unwrap();
    assert_eq!(n.visao("ana")["mapa"]["baus"][0]["aberto"], true);
    assert_eq!(abrir(&mut n, ana, 1, 90).unwrap_err(), "arrombada");
    // A escondida não denuncia que existe.
    n.mudar("bau", 90, |b| (b["aberto"], b["oculto"]) = (false.into(), true.into()));
    n.mover(ana, 50, 0.25, 0.05).unwrap();
}

/// O mapa de sempre, com uma parede em pé entre a segunda casa e a terceira, menos na linha 5.
fn com_paredes() -> Nucleo {
    let mut n = mesa();
    n.mudar("imagem", 40, |m| m["desenho"]["paredes"] = json!({ "casas": 10, "x": 0, "y": 0, "linhas": "v2,0,5 v2,6,4" }));
    n.colher();
    n
}

#[test]
fn parede_segura_o_jogador_e_ele_da_a_volta() {
    let mut n = com_paredes();
    let ana = Papel::Jogador("ana");
    // Dando a volta pela abertura, que ele já conhece, chega.
    n.mover(ana, 50, 0.25, 0.05).unwrap();
    // Sem abertura não passa, e a peça fica onde estava. O mestre move quem quiser.
    n.mudar("imagem", 40, |m| m["desenho"]["paredes"]["linhas"] = "v2,0,10".into());
    assert_eq!(n.mover(ana, 50, 0.05, 0.05).unwrap_err(), "parede");
    assert_eq!(n.doc("peca", 50).unwrap()["x"], 0.25);
    n.mover(Papel::Mestre, 50, 0.05, 0.05).unwrap();
    // Desligadas, ou com o movimento livre, não seguram.
    n.mudar("imagem", 40, |m| m["desenho"]["paredes"]["soltas"] = true.into());
    n.mover(ana, 50, 0.25, 0.05).unwrap();
    n.mudar("imagem", 40, |m| m["desenho"]["paredes"]["soltas"] = false.into());
    n.gravar("config", 0, mapa_de(json!({ "movimento": "livre" }))).unwrap();
    n.mover(ana, 50, 0.05, 0.05).unwrap();
    assert!(n.visao("ana")["mapa"]["paredes"].is_null());
}

#[test]
fn na_luta_a_volta_conta_inteira() {
    let mut n = com_paredes();
    let k = lutando().combate();
    n.guardar_combate(k);
    let vez = n.combate().unwrap().participantes.iter().find(|x| x.personagem == Some(1)).unwrap().id;
    n.lutar(AcaoCombate::Vez { id: vez }, &mut seis, 0).unwrap();
    // Em linha reta seriam 3 m; pela abertura são dez casas, 15 m: não cabe em 9 m.
    let ana = Papel::Jogador("ana");
    assert_eq!(n.mover(ana, 50, 0.25, 0.05).unwrap_err(), "sem_deslocamento");
    n.mover(ana, 50, 0.15, 0.45).unwrap();
    assert_eq!(n.combate().unwrap().andou, 6.0);
}

#[test]
fn porta_secreta_parece_parede() {
    let mut n = com_paredes();
    let ana = Papel::Jogador("ana");
    bau(&mut n, 90, json!({ "tipo": "porta", "x": 0.2, "y": 0.55, "larg": 0.5, "alt": 1, "oculto": true }));
    assert_eq!(n.mover(ana, 50, 0.25, 0.55).unwrap_err(), "parede");
    // O que chega ao jogador é uma parede inteira, sem sinal da porta.
    assert_eq!(n.visao("ana")["mapa"]["paredes"]["linhas"], "v2,0,10");
    n.mudar("bau", 90, |b| b["oculto"] = false.into());
    assert_eq!(n.mover(ana, 50, 0.25, 0.55).unwrap_err(), "porta_fechada");
    n.mudar("bau", 90, |b| b["aberto"] = true.into());
    n.mover(ana, 50, 0.25, 0.55).unwrap();
}

#[test]
fn paredes_na_nevoa_nao_vazam_nem_deixam_adivinhar() {
    let mut n = com_paredes();
    let ana = Papel::Jogador("ana");
    // A metade da direita está coberta: o que há lá não sai daqui.
    n.mudar("imagem", 40, |m| m["desenho"]["paredes"]["linhas"] = "v2,0,2 v8,0,10".into());
    assert_eq!(n.visao("ana")["mapa"]["paredes"]["linhas"], "v2,0,2");
    // Por dentro da névoa só vale quase em linha reta: a volta por onde ninguém viu não é oferecida.
    n.mudar("imagem", 40, |m| m["desenho"]["paredes"]["linhas"] = "v6,0,8".into());
    assert_eq!(n.mover(ana, 50, 0.75, 0.05).unwrap_err(), "parede");
    n.mover(ana, 50, 0.55, 0.05).unwrap();
}

/// Dario, mago do Caio, com dois espaços de 1º círculo e um de 2º, na luta e fora dela.
fn mago(mut n: Nucleo) -> Nucleo {
    n.mudar("personagem", 2, |p| {
        p["ficha"] = json!({ "pv": 10, "prof": 2, "dv": "3d6", "linha": ["Mago 3"], "atributos": { "INT": 16 },
            "recursos": [["Recuperação Arcana", 1, "descanso longo"], ["Magias de 1º círculo", 2, "descanso longo"], ["Magias de 2º círculo", 1, "descanso longo"]],
            "magia": { "atributo": "Inteligência", "cd": 13, "ataque": "+5", "lista": [["Truque", "Raio de Fogo", "Causa 1d10."], ["1º", "Mísseis Mágicos", "Causa 3d4+3."],
                ["1º", "Detectar Magia", "Concentração."], ["2º", "Teia", "Concentração."], ["2º", "Passo Nebuloso", "Ação bônus. Uma vez por descanso longo, não gasta espaço.", "extra"]] } });
        p["nivel"] = 3.into();
    });
    n
}
fn conjuro(nome: &str, como: &str, espaco: i32) -> Conjuro {
    let concentra = ["Detectar Magia", "Teia"].contains(&nome);
    serde_json::from_value(json!({ "nome": nome, "como": como, "espaco": espaco, "concentra": concentra })).unwrap()
}
fn conjurar(n: &mut Nucleo, c: Conjuro) -> Result<String, &'static str> {
    Ok(n.agir(Papel::Jogador("caio"), 2, AcaoPersonagem::Conjurar(c), &mut seis)?.noticia.unwrap())
}

#[test]
fn magia_gasta_espaco_ate_acabar() {
    let mut n = mago(mesa());
    assert_eq!(conjurar(&mut n, conjuro("Mísseis Mágicos", "espaco", 1)).unwrap(), "Dario conjura Mísseis Mágicos com um espaço de 1º círculo");
    conjurar(&mut n, conjuro("Mísseis Mágicos", "espaco", 1)).unwrap();
    assert_eq!(conjurar(&mut n, conjuro("Mísseis Mágicos", "espaco", 1)).unwrap_err(), "sem_espaco");
    // Num espaço maior pode; num menor que a magia, ou que a ficha não tem, não.
    assert_eq!(conjurar(&mut n, conjuro("Teia", "espaco", 1)).unwrap_err(), "sem_espaco");
    assert_eq!(conjurar(&mut n, conjuro("Teia", "espaco", 3)).unwrap_err(), "sem_espaco");
    conjurar(&mut n, conjuro("Mísseis Mágicos", "espaco", 2)).unwrap();
    assert_eq!(p(&n, 2)["gastos"], json!({ "Magias de 1º círculo": 2, "Magias de 2º círculo": 1 }));
    // Truque e ritual não gastam, e magia de círculo não passa por truque.
    assert_eq!(conjurar(&mut n, conjuro("Raio de Fogo", "truque", 0)).unwrap(), "Dario conjura Raio de Fogo");
    assert_eq!(conjurar(&mut n, conjuro("Teia", "truque", 0)).unwrap_err(), "sem_espaco");
    conjurar(&mut n, conjuro("Detectar Magia", "ritual", 0)).unwrap();
    // O dom vale uma vez, e o descanso longo devolve tudo.
    conjurar(&mut n, conjuro("Passo Nebuloso", "dom", 0)).unwrap();
    assert_eq!(conjurar(&mut n, conjuro("Passo Nebuloso", "dom", 0)).unwrap_err(), "sem_espaco");
    assert_eq!(conjurar(&mut n, conjuro("Teia", "dom", 0)).unwrap_err(), "sem_espaco");
    assert_eq!(conjurar(&mut n, conjuro("Desejo", "espaco", 1)).unwrap_err(), "sem_magia");
    assert_eq!(n.agir(Papel::Jogador("ana"), 2, AcaoPersonagem::Conjurar(conjuro("Teia", "ritual", 0)), &mut seis).unwrap_err(), SEM_PERMISSAO);
    n.agir(Papel::Mestre, 2, AcaoPersonagem::DescansoLongo(Diaria::default()), &mut seis).unwrap();
    assert_eq!((&p(&n, 2)["gastos"], &p(&n, 2)["concentra"]), (&json!({}), &Value::Null));
}

#[test]
fn concentracao_e_uma_so() {
    let mut n = mago(mesa());
    conjurar(&mut n, conjuro("Detectar Magia", "espaco", 1)).unwrap();
    assert_eq!(p(&n, 2)["concentra"]["nome"], "Detectar Magia");
    assert_eq!(conjurar(&mut n, conjuro("Teia", "espaco", 2)).unwrap(), "Dario conjura Teia com um espaço de 2º círculo. A concentração em Detectar Magia acabou");
    assert_eq!((&p(&n, 2)["concentra"]["nome"], &p(&n, 2)["condicoes"]), (&json!("Teia"), &json!([CONCENTRANDO])));
    // Enquanto dura, dá para rolar de novo sem gastar. Quando acaba, não.
    conjurar(&mut n, conjuro("Teia", "de_novo", 0)).unwrap();
    n.agir(Papel::Mestre, 2, AcaoPersonagem::Condicao { nome: CONCENTRANDO.into() }, &mut seis).unwrap();
    assert!(p(&n, 2)["concentra"].is_null());
    assert_eq!(conjurar(&mut n, conjuro("Teia", "de_novo", 0)).unwrap_err(), "ja_acabou");
    // Caído não conjura.
    n.agir(Papel::Mestre, 2, AcaoPersonagem::Dano { n: 10, critico: false }, &mut seis).unwrap();
    assert_eq!(conjurar(&mut n, conjuro("Raio de Fogo", "truque", 0)).unwrap_err(), "nao_conjura");
}

#[test]
fn magia_com_alvo_gasta_uma_vez_por_turno() {
    let mut n = na_vez(mago(lutando()), 2);
    let caio = Papel::Jogador("caio");
    let golpe = |c: Conjuro, alvos: Vec<(Id, f64)>| Ataque { personagem: Some(2), nome: c.nome.clone(), efeito: "3d4+3".into(), conjuro: Some(c), alvos, ..Default::default() };
    // Sem alvo nada sai, e nada se gasta.
    assert_eq!(n.atacar(caio, golpe(conjuro("Mísseis Mágicos", "espaco", 1), vec![]), &mut seis).unwrap_err(), "sem_alvo");
    assert_eq!(p(&n, 2)["gastos"], Value::Null);
    let g = n.atacar(caio, golpe(conjuro("Mísseis Mágicos", "espaco", 1), vec![(3, 1.0)]), &mut seis).unwrap();
    assert!(g.rolagens[0].0.starts_with("Mísseis Mágicos (com um espaço de 1º círculo): "));
    assert_eq!(p(&n, 2)["gastos"]["Magias de 1º círculo"], 1);
    // Outro espaço no mesmo turno, não. Outra rolagem da mesma magia, ou um truque, sim.
    assert_eq!(n.atacar(caio, golpe(conjuro("Mísseis Mágicos", "espaco", 2), vec![(4, 1.0)]), &mut seis).unwrap_err(), "um_espaco_por_turno");
    n.atacar(caio, golpe(conjuro("Mísseis Mágicos", "de_novo", 0), vec![(4, 1.0)]), &mut seis).unwrap();
    n.atacar(caio, golpe(conjuro("Raio de Fogo", "truque", 0), vec![(4, 1.0)]), &mut seis).unwrap();
    assert_eq!(conjurar(&mut n, conjuro("Detectar Magia", "ritual", 0)).unwrap_err(), "ritual_na_luta");
    assert_eq!(p(&n, 2)["gastos"], json!({ "Magias de 1º círculo": 1 }));
    n.lutar(AcaoCombate::Proximo { vez: None }, &mut seis, 0).unwrap();
    assert_eq!(conjurar(&mut n, conjuro("Mísseis Mágicos", "de_novo", 0)).unwrap_err(), "ja_acabou");
    assert_eq!(conjurar(&mut n, conjuro("Mísseis Mágicos", "espaco", 1)).unwrap_err(), "fora_da_vez");
    conjurar(&mut n, Conjuro { gasta: "reacao".into(), ..conjuro("Mísseis Mágicos", "espaco", 1) }).unwrap();
}

#[test]
fn nivel_novo_traz_espacos() {
    let mut n = mago(mesa());
    let subir = |n: &mut Nucleo| n.agir(Papel::Mestre, 2, AcaoPersonagem::SubirNivel { rolar: false }, &mut seis).unwrap().avisos.remove(0);
    subir(&mut n);
    let recursos = |n: &Nucleo| p(n, 2)["ficha"]["recursos"].as_array().unwrap().iter().skip(1).map(|r| r[1].as_i64().unwrap()).collect::<Vec<_>>();
    assert_eq!(recursos(&n), [4, 3]);
    // No 5 chegam os de 3º círculo, e a proficiência sobe com a CD e o ataque.
    assert_eq!(subir(&mut n), "Dario subiu para o nível 5. Chegou: espaços de 3º círculo");
    let m = &p(&n, 2)["ficha"]["magia"];
    assert_eq!((recursos(&n), &m["cd"], &m["ataque"]), (vec![4, 3, 2], &json!(14), &json!("+6")));
    // Os do bruxo sobem de círculo, e os gastos continuam gastos.
    n.mudar("personagem", 2, |p| {
        p["ficha"]["linha"] = json!(["Bruxo 2"]);
        p["ficha"]["recursos"] = json!([["Magias de 1º círculo", 2, "descanso curto"]]);
        (p["nivel"], p["gastos"]) = (2.into(), json!({ "Magias de 1º círculo": 1 }));
    });
    subir(&mut n);
    assert_eq!(p(&n, 2)["ficha"]["recursos"], json!([["Magias de 2º círculo", 2, "descanso curto"]]));
    assert_eq!(p(&n, 2)["gastos"], json!({ "Magias de 2º círculo": 1 }));
}

#[test]
fn bau_atras_de_porta_ou_parede_nao_abre() {
    let ana = Papel::Jogador("ana");
    // A parede vai de cima a baixo, com uma porta na primeira casa. O baú está do outro lado, colado nela.
    let montar = |porta: Value| {
        let mut n = com_paredes();
        n.mudar("imagem", 40, |m| m["desenho"]["paredes"]["linhas"] = "v1,1,9".into());
        bau(&mut n, 90, json!({ "cobre": 100 }));
        bau(&mut n, 91, json!({ "tipo": "porta", "x": 0.1, "larg": 0.5 }));
        n.gravar("bau", 91, mapa_de(porta)).unwrap();
        n.colher();
        n
    };
    let ve = |n: &Nucleo, id: Id| n.visao("ana")["mapa"]["baus"].as_array().unwrap().iter().any(|b| b["id"] == id);
    let mut n = montar(json!({ "trancado": true }));
    assert_eq!(abrir(&mut n, ana, 1, 90).unwrap_err(), "porta_fechada");
    assert_eq!(destrancar(&mut n, ana, 1, 90, Jeito::Forca, 20).unwrap_err(), "porta_fechada");
    assert!(ve(&n, 91) && !ve(&n, 90), "vê a porta, e não o que está atrás dela");
    // A própria porta continua ao alcance, e aberta deixa passar.
    n.mudar("bau", 91, |b| b["trancado"] = false.into());
    abrir(&mut n, ana, 1, 91).unwrap();
    assert!(ve(&n, 90));
    abrir(&mut n, ana, 1, 90).unwrap();
    // Uma grade fechada deixa ver, mas não pegar.
    let mut n = montar(json!({ "tipo": "grade" }));
    assert!(ve(&n, 90));
    assert_eq!(abrir(&mut n, ana, 1, 90).unwrap_err(), "porta_fechada");
    // Porta secreta é parede para quem joga. O mestre abre o que quiser.
    let mut n = montar(json!({ "oculto": true }));
    assert!(!ve(&n, 90));
    assert_eq!(abrir(&mut n, ana, 1, 90).unwrap_err(), "parede");
    abrir(&mut n, Papel::Mestre, 1, 90).unwrap();
}

#[test]
fn sem_paredes_a_porta_ainda_guarda_o_bau() {
    let mut n = mesa();
    let ana = Papel::Jogador("ana");
    bau(&mut n, 90, json!({ "y": 0.15, "cobre": 100 }));
    bau(&mut n, 91, json!({ "tipo": "porta", "x": 0.1, "larg": 0.5 }));
    assert_eq!(abrir(&mut n, ana, 1, 90).unwrap_err(), "porta_fechada");
    abrir(&mut n, ana, 1, 91).unwrap();
    abrir(&mut n, ana, 1, 90).unwrap();
}

/// Uma magia pronta na ficha do Dario, para lançar em alguém.
fn lancar(nome: &str, extra: Value) -> Ataque {
    let mut v = json!({ "personagem": 2, "nome": nome, "conjuro": { "nome": nome, "como": "espaco", "espaco": 1 } });
    v.as_object_mut().unwrap().extend(extra.as_object().unwrap().clone());
    serde_json::from_value(v).unwrap()
}
fn com_magias(mut n: Nucleo) -> Nucleo {
    n.mudar("personagem", 2, |p| {
        for nome in ["Armadura Arcana", "Ajuda", "Bênção", "Imobilizar", "Explosão"] {
            p["ficha"]["magia"]["lista"].as_array_mut().unwrap().push(json!(["1º", nome, "Faz algo."]));
        }
        p["ficha"]["recursos"][1][1] = 9.into();
        p["ficha"]["ca"] = 10.into();
        p["ficha"]["atributos"]["DES"] = 14.into();
    });
    n
}

#[test]
fn armadura_arcana_em_si_e_em_aliado() {
    let (mut n, caio) = (com_magias(mago(mesa())), Papel::Jogador("caio"));
    let marca = json!({ "condicao": "Armadura Arcana", "encanto": { "ca_base": 13, "dura": 480 } });
    let g = n.atacar(caio, lancar("Armadura Arcana", json!({ "gente": [2], "marca": marca })), &mut seis).unwrap();
    assert_eq!(g.noticia.unwrap(), "Dario conjura Armadura Arcana em si com um espaço de 1º círculo");
    assert_eq!((Nucleo::ca_de(p(&n, 2)), g.rolagens.len()), (15, 0));
    let g = n.atacar(caio, lancar("Armadura Arcana", json!({ "gente": [1], "marca": marca })), &mut seis).unwrap();
    assert!(g.noticia.unwrap().starts_with("Dario conjura Armadura Arcana em "));
    assert!(textos(p(&n, 1), "condicoes").contains(&"Armadura Arcana".to_string()));
    // O descanso curto não tira o que dura oito horas; o longo tira. À mão, sai na hora.
    n.agir(Papel::Mestre, 1, AcaoPersonagem::DescansoCurto, &mut seis).unwrap();
    assert!(p(&n, 1)["magias"]["Armadura Arcana"].is_object());
    n.agir(Papel::Mestre, 1, AcaoPersonagem::DescansoLongo(Diaria::default()), &mut seis).unwrap();
    assert!(p(&n, 1)["magias"]["Armadura Arcana"].is_null() && !textos(p(&n, 1), "condicoes").contains(&"Armadura Arcana".to_string()));
    n.agir(caio, 2, AcaoPersonagem::Condicao { nome: "Armadura Arcana".into() }, &mut seis).unwrap();
    assert_eq!(Nucleo::ca_de(p(&n, 2)), 10);
    // Sem ninguém escolhido, não sai e não gasta; e não serve para ferir fora da luta.
    let gastos = p(&n, 2)["gastos"].clone();
    assert_eq!(n.atacar(caio, lancar("Armadura Arcana", json!({ "marca": marca })), &mut seis).unwrap_err(), "sem_alvo");
    assert_eq!(n.atacar(caio, lancar("Explosão", json!({ "gente": [1], "efeito": "2d6" })), &mut seis).unwrap_err(), "sem_alvo");
    assert_eq!(p(&n, 2)["gastos"], gastos);
}

#[test]
fn pv_a_mais_vao_embora_sem_ferir() {
    let (mut n, caio) = (com_magias(mago(mesa())), Papel::Jogador("caio"));
    let max = Nucleo::pv_max(p(&n, 1));
    n.mudar("personagem", 1, |p| p["ferimento"] = 3.into());
    let marca = json!({ "condicao": "Ajuda", "encanto": { "pv": 5, "dura": 480 } });
    for _ in 0..2 {
        n.atacar(caio, lancar("Ajuda", json!({ "gente": [1, 2], "marca": marca })), &mut seis).unwrap();
    }
    assert_eq!((Nucleo::pv_max(p(&n, 1)), Nucleo::pv(p(&n, 1))), (max + 5, max + 2));
    n.agir(Papel::Mestre, 1, AcaoPersonagem::Condicao { nome: "Ajuda".into() }, &mut seis).unwrap();
    assert_eq!((Nucleo::pv_max(p(&n, 1)), Nucleo::pv(p(&n, 1))), (max, max));
}

#[test]
fn quem_resiste_escapa_da_magia() {
    let (mut n, caio) = (com_magias(na_vez(mago(lutando()), 2)), Papel::Jogador("caio"));
    let mut k = n.combate().unwrap();
    k.participantes.iter_mut().find(|p| p.id == 4).unwrap().ficha["salvas"] = json!([0, 9, 0, 0, 9, 0]);
    k.participantes.iter_mut().filter(|p| p.personagem.is_none()).for_each(|p| p.ficha["pv"] = 50.into());
    n.guardar_combate(Some(k));
    let salva = |a: &str, metade: bool| json!({ "atributo": a, "cd": 13, "metade": metade });
    // Seis no dado: só quem soma 9 passa.
    let marca = json!({ "condicao": "Paralisado", "rodadas": 10, "encanto": { "dura": 1 } });
    let conj = json!({ "nome": "Imobilizar", "como": "espaco", "espaco": 1, "concentra": true });
    let g = n.atacar(caio, lancar("Imobilizar", json!({ "alvos": [[3, 1], [4, 1]], "marca": marca, "salva": salva("SAB", false), "conjuro": conj })), &mut seis).unwrap();
    let noticia = g.noticia.unwrap();
    assert!(noticia.contains("fica paralisado") && noticia.contains("resistiu"), "{noticia}");
    assert_eq!(g.avisos.len(), 2);
    let tem = |n: &Nucleo, id: Id| n.combate().unwrap().um(id).unwrap().condicoes.contains(&"Paralisado".to_string());
    assert_eq!((tem(&n, 3), tem(&n, 4)), (true, false));
    // Perdeu a concentração, o outro se solta.
    n.agir(Papel::Mestre, 2, AcaoPersonagem::Condicao { nome: CONCENTRANDO.into() }, &mut seis).unwrap();
    assert!(!tem(&n, 3) && n.combate().unwrap().um(3).unwrap().prazos.is_empty());
    // Dano com salvaguarda: metade para quem passou.
    n.lutar(AcaoCombate::Proximo { vez: None }, &mut seis, 0).unwrap();
    let mut n = na_vez(n, 2);
    n.atacar(caio, lancar("Explosão", json!({ "alvos": [[3, 1], [4, 1]], "efeito": "2d6", "salva": salva("DES", true) })), &mut seis).unwrap();
    let feridas: Vec<i32> = [3, 4].iter().map(|id| n.combate().unwrap().um(*id).unwrap().ferimento).collect();
    assert_eq!(feridas, [12, 6]);
}

#[test]
fn dardos_se_dividem_entre_os_alvos() {
    let (mut n, caio) = (com_magias(na_vez(mago(lutando()), 2)), Papel::Jogador("caio"));
    let mut k = n.combate().unwrap();
    k.participantes.iter_mut().filter(|p| p.personagem.is_none()).for_each(|p| p.ficha["pv"] = 50.into());
    n.guardar_combate(Some(k));
    // 3d4+3 com tudo no máximo dá 15: dois dardos num, um no outro.
    n.atacar(caio, lancar("Explosão", json!({ "alvos": [[3, 2.0 / 3.0], [4, 1.0 / 3.0]], "efeito": "3d4+3" })), &mut |lados| lados).unwrap();
    let feridas: Vec<i32> = [3, 4].iter().map(|id| n.combate().unwrap().um(*id).unwrap().ferimento).collect();
    assert_eq!(feridas, [10, 5]);
}

#[test]
fn efeito_de_luta_acaba_com_ela() {
    let (mut n, caio) = (com_magias(na_vez(mago(lutando()), 2)), Papel::Jogador("caio"));
    let marca = json!({ "condicao": "Bênção", "rodadas": 10, "encanto": { "ca_mais": 2, "dura": 1 } });
    n.mudar("personagem", 1, |p| p["ficha"]["ca"] = 14.into());
    n.atacar(caio, lancar("Bênção", json!({ "alvos": [[1, 1]], "marca": marca })), &mut seis).unwrap();
    let quem = n.combate().unwrap().um(1).unwrap().personagem.unwrap();
    assert_eq!(p(&n, quem)["magias"]["Bênção"]["ca_mais"], 2);
    n.lutar(AcaoCombate::Encerrar { xp: None, limpar: false }, &mut seis, 0).unwrap();
    assert!(p(&n, quem)["magias"]["Bênção"].is_null() && textos(p(&n, quem), "condicoes").is_empty());
}

#[test]
fn concentracao_num_inimigo_acaba_com_a_luta() {
    for (dura, fica) in [(1, false), (60, true)] {
        let mut n = com_magias(mago(lutando()));
        let quem = n.combate().unwrap().um(1).unwrap().personagem.unwrap();
        n.mudar("personagem", quem, |p| {
            p["condicoes"] = json!(["Concentrando", "Bênção"]);
            p["magias"] = json!({ "Bênção": { "de": quem, "concentra": true, "dura": dura } });
        });
        n.lutar(AcaoCombate::Encerrar { xp: None, limpar: false }, &mut seis, 0).unwrap();
        assert_eq!(textos(p(&n, quem), "condicoes").iter().any(|c| *c == "Concentrando"), fica);
    }
}

/// Duas salas de 5 por 10 casas com uma porta fechada no meio da parede, tudo na névoa. Bruna está na da esquerda.
fn duas_salas(escuro: bool) -> Nucleo {
    let mut n = mesa();
    n.gravar("bau", 90, mapa_de(json!({ "mapa": 40, "tipo": "porta", "x": 0.5, "y": 0.55, "larg": 0.5, "alt": 1, "aberto": false }))).unwrap();
    let desenho = json!({ "nevoa": true, "salas": [], "passos": [], "visao": 4, "escuro": escuro, "grade": { "ligada": true, "casas": 10, "x": 0, "y": 0 },
        "paredes": { "casas": 10, "x": 0, "y": 0, "linhas": "v5,0,5 v5,6,4" } });
    n.gravar("imagem", 40, mapa_de(json!({ "desenho": desenho }))).unwrap();
    n.mudar("personagem", 1, |p| p["ficha"]["equipamento"] = json!(["Adaga", "2 tochas", "Lanterna coberta"]));
    n.mudar("peca", 50, |p| (p["x"], p["y"]) = (0.25.into(), 0.55.into()));
    n.mudar("peca", 51, |p| (p["x"], p["y"]) = (0.65.into(), 0.55.into()));
    n.mudar("imagem", 40, |m| m["desenho"]["passos"] = json!([]));
    n.colher();
    n
}
fn ve(n: &Nucleo, x: f64, y: f64) -> bool {
    Desenho::de(&n.doc("imagem", 40).unwrap()["desenho"]).aberto([x, y], 1.0)
}

#[test]
fn a_nevoa_nao_atravessa_parede_nem_porta() {
    let mut n = duas_salas(false);
    let ana = Papel::Jogador("ana");
    n.mover(ana, 50, 0.45, 0.55).unwrap();
    assert!(ve(&n, 0.45, 0.25) && ve(&n, 0.15, 0.55));
    assert!(!ve(&n, 0.55, 0.55) && !ve(&n, 0.55, 0.45), "a porta e a parede tapam");
    abrir(&mut n, ana, 1, 90).unwrap();
    assert!(ve(&n, 0.55, 0.55) && ve(&n, 0.75, 0.55), "pela porta aberta se vê a outra sala");
    assert!(!ve(&n, 0.55, 0.15), "mas não o canto atrás da parede");
    let passos = &n.doc("imagem", 40).unwrap()["desenho"]["passos"];
    assert_eq!((passos.as_array().unwrap().len(), texto(&passos[0], "casas").split(';').count()), (1, 2), "cada descoberta fica separada");
    // O mestre larga a peça do outro lado da parede: o caminho entre os dois lugares não conta.
    let mut n = duas_salas(false);
    n.mover(Papel::Mestre, 50, 0.95, 0.15).unwrap();
    assert!(ve(&n, 0.95, 0.15) && !ve(&n, 0.25, 0.55));
}

#[test]
fn no_escuro_cada_um_ve_ate_onde_a_luz_vai() {
    let mut n = duas_salas(true);
    let ana = Papel::Jogador("ana");
    n.mover(ana, 50, 0.25, 0.45).unwrap();
    assert!(ve(&n, 0.25, 0.45) && ve(&n, 0.35, 0.45) && !ve(&n, 0.05, 0.85), "sem luz, só o que está do lado");
    n.agir(ana, 1, AcaoPersonagem::Acender { fonte: "tocha".into() }, &mut seis).unwrap();
    assert!(ve(&n, 0.05, 0.85) && !ve(&n, 0.55, 0.45));
    assert_eq!(p(&n, 1)["ficha"]["equipamento"], json!(["Adaga", "Tocha", "Lanterna coberta"]));
    assert_eq!(p(&n, 1)["condicoes"], json!(["Tocha acesa"]));
    n.agir(ana, 1, AcaoPersonagem::Acender { fonte: "lanterna".into() }, &mut seis).unwrap();
    assert_eq!(p(&n, 1)["condicoes"], json!(["Lanterna acesa"]));
    assert_eq!(n.agir(ana, 1, AcaoPersonagem::Acender { fonte: "vela".into() }, &mut seis).unwrap_err(), "sem_recurso");
    // O vulto do outro lado só aparece com a porta aberta e enquanto houver luz nele.
    let vultos = |n: &Nucleo| n.visao("ana")["mapa"]["pecas"].as_array().unwrap().iter().filter(|p| p["id"] == 51).count();
    assert_eq!(vultos(&n), 0);
    n.mover(ana, 50, 0.45, 0.55).unwrap();
    abrir(&mut n, ana, 1, 90).unwrap();
    assert_eq!(vultos(&n), 1);
    n.agir(ana, 1, AcaoPersonagem::Condicao { nome: "Lanterna acesa".into() }, &mut seis).unwrap();
    assert_eq!(vultos(&n), 0, "apagou");
    n.mudar("personagem", 1, |p| p["ficha"]["sentidos"] = "Visão no escuro, 18 m".into());
    assert_eq!(vultos(&n), 1, "enxerga no escuro");
    // Uma luz do mapa, longe, mostra o que está em volta dela.
    let mut n = duas_salas(true);
    let mut d = n.doc("imagem", 40).unwrap()["desenho"].clone();
    d["luzes"] = json!([{ "x": 0.05, "y": 0.05, "casas": 2 }]);
    n.gravar("imagem", 40, mapa_de(json!({ "desenho": d }))).unwrap();
    assert!(ve(&n, 0.05, 0.15) && !ve(&n, 0.05, 0.75), "acesa, ela já aparece");
}

fn subir_para(n: &mut Nucleo, id: Id, nivel: usize) -> Resposta {
    n.gravar("personagem", id, mapa_de(json!({ "nivel": nivel - 1 }))).unwrap();
    n.agir(Papel::Mestre, id, AcaoPersonagem::SubirNivel { rolar: false }, &mut seis)
}
fn evoluir(n: &mut Nucleo, id: Id, mut e: Value) -> Resposta {
    // Como chega do navegador: uma mensagem só, com a ação e o que foi escolhido lado a lado.
    e["acao"] = json!("evoluir");
    n.agir(Papel::Jogador("ana"), id, serde_json::from_value(e).unwrap(), &mut seis)
}

#[test]
fn o_nivel_novo_traz_os_contadores_da_classe() {
    let mut n = mesa();
    n.mudar("personagem", 1, |p| {
        p["ficha"] = json!({ "linha": ["Monge 1"], "dv": "1d8", "pv": 9, "prof": 2, "desl": "9 m", "ca": 15, "caNota": "Sem armadura", "atributos": { "FOR": 12, "DES": 17, "SAB": 14, "CON": 13 },
            "ataques": [["Golpe desarmado", "+5", "1d6+3 contundente", ""], ["Arco curto", "+5", "1d6+3 perfurante", ""]],
            "caracteristicas": [["Passo Leve", "Usa tantas vezes por descanso longo quanto a sua proficiência."]], "recursos": [["Passo Leve", 2, "descanso longo"]] })
    });
    let r = subir_para(&mut n, 1, 2).unwrap();
    assert_eq!(r.avisos, ["Bruna subiu para o nível 2. Chegou: Pontos de Foco: 2, Metabolismo Incomum: 1, deslocamento de 12 m"]);
    for nivel in 3..=5 {
        n.mudar("personagem", 1, |p| p["ficha"]["linha"][0] = format!("Monge {}", nivel - 1).into());
        subir_para(&mut n, 1, nivel).unwrap();
    }
    let f = p(&n, 1)["ficha"].clone();
    assert_eq!(f["recursos"], json!([["Passo Leve", 3, "descanso longo"], ["Pontos de Foco", 5, "descanso curto"], ["Metabolismo Incomum", 1, "descanso longo"]]));
    assert_eq!(f["ataques"], json!([["Golpe desarmado", "+6", "1d8+3 contundente", ""], ["Arco curto", "+6", "1d6+3 perfurante", ""]]));
    assert_eq!(p(&n, 1)["subida"]["pv"], json!([27, 33]));
    // A melhoria do nível 4 ficou esperando a escolha de quem joga.
    assert_eq!(n.visao("ana")["meus"][0]["escolhas"], json!([["atributos", 1]]));
    for errado in [json!({ "DES": 1 }), json!({ "DES": 3 }), json!({ "XXX": 2 })] {
        assert!(evoluir(&mut n, 1, json!({ "que": "atributos", "mais": errado })).is_err());
    }
    evoluir(&mut n, 1, json!({ "que": "atributos", "mais": { "DES": 1, "CON": 1 } })).unwrap();
    let f = p(&n, 1)["ficha"].clone();
    assert_eq!((f["atributos"]["DES"].clone(), f["ca"].clone(), f["pv"].clone()), (json!(18), json!(16), json!(38)));
    assert_eq!((&f["ataques"][0][1], &f["ataques"][0][2]), (&json!("+7"), &json!("1d8+4 contundente")));
    assert_eq!(p(&n, 1)["escolhas"], json!([]));
    assert!(evoluir(&mut n, 1, json!({ "que": "atributos", "mais": { "DES": 2 } })).is_err(), "só uma vez");
}

#[test]
fn escolhas_do_nivel_mexem_na_ficha() {
    let mut n = mesa();
    n.mudar("personagem", 1, |p| {
        p["escolhas"] = json!([["atributos", 2], ["pericias", 1], ["estilo", 1]]);
        p["nivel"] = 4.into();
        p["ficha"] = json!({ "linha": ["Paladina 4"], "pv": 30, "prof": 2, "ca": 18, "caNota": "Cota de malha e escudo", "pericias": ["Religião", "Atletismo"], "atributos": { "FOR": 16, "DES": 10, "CAR": 15 },
            "ataques": [["Espada longa", "+5", "1d8+3 cortante", ""], ["Chama Sagrada", "+4", "1d8 radiante", ""]],
            "magia": { "atributo": "Carisma", "cd": 12, "ataque": "+4", "lista": [["Truque", "Chama Sagrada", "Causa 1d8 radiante."]] } })
    });
    evoluir(&mut n, 1, json!({ "que": "talento", "nome": "Pé de Ferro", "texto": "Não cai fácil.", "atributo": "CAR" })).unwrap();
    evoluir(&mut n, 1, json!({ "que": "atributos", "mais": { "FOR": 2 } })).unwrap();
    assert!(evoluir(&mut n, 1, json!({ "que": "pericias", "pericias": ["Furtividade"] })).is_err(), "só no que já é treinado");
    evoluir(&mut n, 1, json!({ "que": "pericias", "pericias": ["Religião"] })).unwrap();
    evoluir(&mut n, 1, json!({ "que": "poder", "escolha": "estilo", "nome": "Estilo: Defesa", "texto": "+1 na CA." })).unwrap();
    let x = p(&n, 1);
    assert_eq!(x["escolhas"], json!([]));
    assert_eq!(x["ficha"]["ataques"], json!([["Espada longa", "+6", "1d8+4 cortante", ""], ["Chama Sagrada", "+5", "1d8 radiante", ""]]));
    assert_eq!((x["ficha"]["ca"].clone(), x["ficha"]["magia"]["cd"].clone(), x["ficha"]["magia"]["ataque"].clone()), (json!(19), json!(13), json!("+5")));
    assert_eq!(x["ficha"]["especialidades"], json!(["Religião"]));
    subir_para(&mut n, 1, 5).unwrap();
    assert_eq!(p(&n, 1)["ficha"]["ataques"][1], json!(["Chama Sagrada", "+6", "2d8 radiante", ""]));
    assert_eq!(p(&n, 1)["ficha"]["magia"]["lista"][0][2], "Causa 2d8 radiante.");
}

#[test]
fn o_turno_lembra_o_que_ja_foi_usado() {
    let mut n = lutando();
    let mut k = n.combate().unwrap();
    let ana = k.participantes.iter().find(|p| p.personagem == Some(1)).unwrap().id;
    k.abrir_vez(ana);
    n.guardar_combate(Some(k));
    n.mudar("personagem", 1, |p| p["ficha"]["recursos"] = json!([["Fúria", 1, "descanso longo"], ["Surto de Ação", 1, "descanso curto"]]));
    let ana = Papel::Jogador("ana");
    let turno = |n: &Nucleo| n.combate().map(|k| (k.acao, k.bonus, k.golpes)).unwrap();
    let eu = n.combate().unwrap().vez;
    n.anotar_gasto(eu, juiz::Gasto::Acao, "Espada", true);
    n.anotar_gasto(eu, juiz::Gasto::Acao, "Espada", true);
    assert_eq!(turno(&n), ("Espada".into(), String::new(), 2));
    // Com a ação gasta, só corre com a ação bônus quem tem um poder que deixa; desistir devolve.
    assert_eq!(n.correr(ana, 1).unwrap_err(), "sem_acao");
    n.mudar("personagem", 1, |p| p["ficha"]["caracteristicas"] = json!([["Ação Ardilosa", "Correr com a ação bônus."]]));
    n.correr(ana, 1).unwrap();
    assert_eq!(turno(&n).1, "Correr");
    n.correr(ana, 0).unwrap();
    assert_eq!(turno(&n).1, "");
    let feito = n.marcar_turno(ana, "bonus", "Fúria", Some("Fúria".into())).unwrap();
    assert!(feito.noticia.unwrap().ends_with("usa Fúria"));
    assert_eq!(n.marcar_turno(ana, "bonus", "Fúria", Some("Fúria".into())).unwrap_err(), "sem_bonus");
    n.marcar_turno(ana, "acao", "", Some("Surto de Ação".into())).unwrap();
    assert_eq!(turno(&n), (String::new(), "Fúria".into(), 0));
    assert!(n.marcar_turno(Papel::Jogador("beto"), "acao", "Esquivar", None).is_err());
    n.proximo_turno(ana, None, &mut |_| 10).unwrap();
    assert_eq!(turno(&n), (String::new(), String::new(), 0));
}

#[test]
fn quem_espera_na_sala_aparece_quando_e_visto() {
    let mut n = duas_salas(false);
    let mapa = id_em(n.doc("peca", 50).unwrap(), "mapa").unwrap();
    let guarda = |x: f64, y: f64, bando: &str| mapa_de(json!({ "mapa": mapa, "criatura": 7, "nome": "Vulto", "x": x, "y": y, "casas": 1, "revelada": false, "espera": true, "bando": bando }));
    let (x, y) = { let p = n.doc("peca", 50).unwrap(); (numero(p, "x"), numero(p, "y")) };
    n.mudar("imagem", mapa, |i| i["desenho"]["nevoa"] = false.into());
    n.gravar("peca", 900, guarda(x, y, "Sala 1")).unwrap();
    n.gravar("peca", 901, guarda(0.95, 0.5, "Sala 2")).unwrap();
    n.gravar("peca", 902, guarda(0.9, 0.5, "Sala 2")).unwrap();
    n.mover(Papel::Mestre, 50, x, y).unwrap();
    let visto = |n: &Nucleo, id: Id| { let p = n.doc("peca", id).unwrap(); (ligado(p, "revelada"), ligado(p, "espera")) };
    assert_eq!(visto(&n, 900), (true, false));
    assert_eq!((visto(&n, 901), visto(&n, 902)), ((false, true), (false, true)), "a parede tapa");
    n.mover(Papel::Mestre, 50, 0.85, 0.5).unwrap();
    assert_eq!((visto(&n, 901), visto(&n, 902)), ((true, false), (true, false)));
}

// ---------- as regras da luta ----------

/// Bruna (personagem 1, participante 1) com armas na ficha, ao lado do goblin 3; é a vez dela.
fn armada(ficha: Value) -> Nucleo {
    let mut n = lutando();
    n.mudar("personagem", 1, |p| {
        p["ficha"]["ataques"] = json!([["Espada", "+7", "1d8+4 cortante", "Com duas mãos, 1d10"], ["Arco", "+5", "1d6+2 perfurante", "24/96 m"], ["Ataque Furtivo", "", "1d6", "Soma ao golpe"]]);
        p["ficha"].as_object_mut().unwrap().extend(mapa_de(ficha));
    });
    n.gravar("peca", 52, mapa_de(json!({ "mapa": 40, "participante": 3, "x": 0.15, "y": 0.05, "casas": 1, "revelada": true }))).unwrap();
    let mut k = n.combate().unwrap();
    k.participantes.iter_mut().filter(|p| p.personagem.is_none()).for_each(|p| p.ficha["pv"] = 90.into());
    n.guardar_combate(Some(k));
    n
}
fn com(nome: &str, alvo: Id) -> Ataque {
    Ataque { personagem: Some(1), nome: nome.into(), bonus: Some(7), efeito: "1d8+4 cortante".into(), alvos: vec![(alvo, 1.0)], ..Default::default() }
}
fn ferida(n: &Nucleo, id: Id) -> i32 {
    n.combate().unwrap().um(id).unwrap().ferimento
}
const ANA: Papel = Papel::Jogador("ana");

#[test]
fn um_ataque_por_acao() {
    let mut n = armada(json!({}));
    n.atacar(ANA, com("Espada", 3), &mut seis).unwrap();
    let antes = ferida(&n, 3);
    assert_eq!(n.atacar(ANA, com("Espada", 3), &mut seis).unwrap_err(), "sem_acao");
    assert_eq!(ferida(&n, 3), antes, "o golpe recusado não fere");
    assert_eq!(n.marcar_turno(ANA, "acao", "Esquivar", None).unwrap_err(), "sem_acao");
    // Quem joga não pode dizer que o mestre deixou; o mestre pode.
    assert_eq!(n.atacar(ANA, Ataque { mesmo_assim: true, ..com("Espada", 3) }, &mut seis).unwrap_err(), "sem_acao");
    assert_eq!(n.atacar(Papel::Mestre, com("Espada", 3), &mut seis).unwrap_err(), "sem_acao");
    n.atacar(Papel::Mestre, Ataque { mesmo_assim: true, ..com("Espada", 3) }, &mut seis).unwrap();
    // Com Ataque Extra são dois, e só dois.
    let mut n = armada(json!({ "caracteristicas": [["Ataque Extra", "Dois ataques por ação."]], "recursos": [["Surto de Ação", 1, "descanso curto"]] }));
    n.atacar(ANA, com("Espada", 3), &mut seis).unwrap();
    n.atacar(ANA, com("Espada", 3), &mut seis).unwrap();
    assert_eq!(n.atacar(ANA, com("Espada", 3), &mut seis).unwrap_err(), "sem_acao");
    // O Surto de Ação devolve a ação uma vez.
    n.marcar_turno(ANA, "acao", "", Some("Surto de Ação".into())).unwrap();
    n.atacar(ANA, com("Espada", 3), &mut seis).unwrap();
    assert!(n.marcar_turno(ANA, "acao", "", Some("Surto de Ação".into())).is_err());
}

#[test]
fn criatura_tem_os_ataques_que_a_ficha_diz() {
    let mut n = na_vez(armada(json!({})), 3);
    let mordida = || Ataque { participante: Some(3), nome: "Mordida".into(), bonus: Some(9), efeito: "1d4 perfurante".into(), nota: "alcance 1,5 m".into(), alvos: vec![(1, 1.0)], ..Default::default() };
    n.atacar(Papel::Mestre, mordida(), &mut seis).unwrap();
    assert_eq!(n.atacar(Papel::Mestre, mordida(), &mut seis).unwrap_err(), "sem_acao");
    let mut k = n.combate().unwrap();
    k.um(3).unwrap().ficha["golpes"] = 2.into();
    n.guardar_combate(Some(k));
    n.atacar(Papel::Mestre, mordida(), &mut seis).unwrap();
    assert_eq!(n.atacar(Papel::Mestre, mordida(), &mut seis).unwrap_err(), "sem_acao");
    // Fora da vez, uma reação por rodada.
    let mut n = armada(json!({}));
    n.atacar(Papel::Mestre, mordida(), &mut seis).unwrap();
    assert_eq!(n.atacar(Papel::Mestre, mordida(), &mut seis).unwrap_err(), "sem_reacao");
}

#[test]
fn o_golpe_do_jogador_sai_da_ficha() {
    let mut n = armada(json!({}));
    let inventado = Ataque { bonus: Some(99), efeito: "99d12+900".into(), critico: true, ..com("Espada", 3) };
    let g = n.atacar(ANA, inventado, &mut |l| l.min(10)).unwrap();
    assert_eq!((g.rolagens[0].1.total, ferida(&n, 3)), (17, 12));
    let mut n = armada(json!({}));
    assert_eq!(n.atacar(ANA, com("Espada vorpal", 3), &mut seis).unwrap_err(), "nao_esta_na_ficha");
    assert_eq!(n.atacar(ANA, Ataque { alvos: vec![(3, 1.0), (2, 1.0)], ..com("Espada", 3) }, &mut seis).unwrap_err(), "um_alvo");
    assert_eq!(n.atacar(ANA, Ataque { gasta: "bonus".into(), ..com("Espada", 3) }, &mut seis).unwrap_err(), "bonus_depois");
    n.atacar(ANA, Ataque { efeito: "1d10+4 cortante".into(), ..com("Espada", 3) }, &mut |l| if l == 20 { 12 } else { l }).unwrap();
    assert_eq!(ferida(&n, 3), 14, "com duas mãos");
}

#[test]
fn longe_demais_e_parede_nao_deixam() {
    let mut n = armada(json!({}));
    n.gravar("peca", 52, mapa_de(json!({ "x": 0.45, "y": 0.05 }))).unwrap();
    assert_eq!(n.atacar(ANA, com("Espada", 3), &mut seis).unwrap_err(), "longe_demais");
    let g = n.atacar(ANA, com("Arco", 3), &mut |l| if l == 20 { 12 } else { 3 }).unwrap();
    assert_eq!(ferida(&n, 3), 5, "{g:?}");
}

#[test]
fn condicoes_pesam_no_ataque() {
    let mut n = armada(json!({}));
    n.lutar(AcaoCombate::Condicao { id: 3, nome: "Caído".into(), rodadas: 0 }, &mut seis, 0).unwrap();
    let g = n.atacar(ANA, com("Espada", 3), &mut seis).unwrap();
    assert!(g.rolagens[0].1.detalhe.contains("descarta"), "de perto, contra caído, com vantagem");
    // Envenenado e contra caído: um cancela o outro.
    let mut n = armada(json!({}));
    n.lutar(AcaoCombate::Condicao { id: 3, nome: "Caído".into(), rodadas: 0 }, &mut seis, 0).unwrap();
    n.agir(Papel::Mestre, 1, AcaoPersonagem::Condicao { nome: "Envenenado".into() }, &mut seis).unwrap();
    let g = n.atacar(ANA, com("Espada", 3), &mut seis).unwrap();
    assert!(!g.rolagens[0].1.detalhe.contains("descarta"));
}

#[test]
fn resistencia_sai_da_ficha_de_quem_recebe() {
    for (defesas, dano) in [("Resistência a dano cortante", 5), ("Imunidade a dano cortante", 0), ("Vulnerabilidade a dano cortante", 20), ("Resistência a dano de fogo", 10)] {
        let mut n = armada(json!({}));
        let mut k = n.combate().unwrap();
        k.um(3).unwrap().ficha["defesas"] = defesas.into();
        n.guardar_combate(Some(k));
        n.atacar(ANA, com("Espada", 3), &mut |l| if l == 20 { 12 } else { 6 }).unwrap();
        assert_eq!(ferida(&n, 3), dano, "{defesas}");
    }
}

#[test]
fn caido_nao_age_e_testa_uma_vez_no_comeco_da_vez() {
    let mut n = armada(json!({}));
    n.agir(Papel::Mestre, 1, AcaoPersonagem::Dano { n: 20, critico: false }, &mut seis).unwrap();
    assert_eq!(n.atacar(ANA, com("Espada", 3), &mut seis).unwrap_err(), "caido_nao_age");
    assert_eq!(n.marcar_turno(ANA, "acao", "Esquivar", None).unwrap_err(), "caido_nao_age");
    assert_eq!(n.agir(ANA, 1, AcaoPersonagem::Morte, &mut seis).unwrap_err(), "teste_na_vez");
    assert_eq!(inteiro(p(&n, 1), "falhas"), 0);
    // Uma volta inteira: um teste só, quando a vez chega.
    for _ in 0..4 {
        n.proximo_turno(Papel::Mestre, None, &mut seis).unwrap();
    }
    assert_eq!((n.combate().unwrap().vez, inteiro(p(&n, 1), "falhas")), (1, 1));
    // Fora da luta, um por vez, e o mestre libera o próximo.
    let mut n = mesa();
    n.agir(Papel::Mestre, 1, AcaoPersonagem::Dano { n: 20, critico: false }, &mut seis).unwrap();
    n.agir(ANA, 1, AcaoPersonagem::Morte, &mut seis).unwrap();
    assert_eq!(n.agir(ANA, 1, AcaoPersonagem::Morte, &mut seis).unwrap_err(), "espera_o_mestre");
    n.agir(Papel::Mestre, 1, AcaoPersonagem::LiberarMorte, &mut seis).unwrap();
    n.agir(ANA, 1, AcaoPersonagem::Morte, &mut seis).unwrap();
    assert_eq!(inteiro(p(&n, 1), "falhas"), 2);
}

#[test]
fn toque_duplo_nao_pula_a_vez_de_ninguem() {
    let mut n = lutando();
    n.mudar("personagem", 2, |p| p["dono"] = "ana".into());
    n.lutar(AcaoCombate::Retirar { id: 3 }, &mut seis, 0).unwrap();
    n.proximo_turno(ANA, Some(1), &mut seis).unwrap();
    n.proximo_turno(ANA, Some(1), &mut seis).unwrap();
    assert_eq!(n.combate().unwrap().vez, 2);
}

#[test]
fn iniciativa_vale_a_primeira_e_soma_o_talento() {
    let mut n = mesa();
    n.mudar("personagem", 1, |p| p["ficha"]["caracteristicas"] = json!([["Alerta", "Soma a proficiência."]]));
    n.lutar(montar(vec![1, 2], vec![(5, 1)]), &mut seis, 0).unwrap();
    let f = n.agir(ANA, 1, AcaoPersonagem::Iniciativa { modo: Modo::Normal }, &mut |_| 10).unwrap();
    assert_eq!(f.rolagem.unwrap().2.total, 14);
    assert_eq!(n.agir(ANA, 1, AcaoPersonagem::Iniciativa { modo: Modo::Normal }, &mut |_| 20).unwrap_err(), "ja_rolou");
}

#[test]
fn concentracao_acaba_junto_com_a_magia() {
    let (mut n, caio) = (com_magias(na_vez(mago(lutando()), 2)), Papel::Jogador("caio"));
    let conj = json!({ "nome": "Bênção", "como": "espaco", "espaco": 1, "concentra": true });
    n.agir(Papel::Mestre, 1, AcaoPersonagem::Condicao { nome: "Cego".into() }, &mut seis).unwrap();
    n.atacar(caio, lancar("Bênção", json!({ "alvos": [[1, 1]], "marca": { "condicao": "Cego", "rodadas": 1, "encanto": { "dura": 1 } }, "conjuro": conj })), &mut seis).unwrap();
    assert!(textos(p(&n, 2), "condicoes").contains(&CONCENTRANDO.to_string()));
    for _ in 0..3 {
        n.proximo_turno(Papel::Mestre, None, &mut seis).unwrap();
    }
    assert!(!textos(p(&n, 2), "condicoes").contains(&CONCENTRANDO.to_string()));
    assert_eq!(p(&n, 1)["condicoes"], json!(["Cego"]), "a cegueira que já existia continua");
}

#[test]
fn poder_cura_pela_ficha_e_gasta_o_uso() {
    let mut n = armada(json!({ "recursos": [["Retomar o Fôlego", 2, "descanso curto"], ["Fúria", 2, "descanso longo"]] }));
    let usar = |n: &mut Nucleo, nome: &str| n.agir(ANA, 1, AcaoPersonagem::Poder { nome: nome.into(), em: None, quanto: 0 }, &mut seis);
    assert_eq!(usar(&mut n, "Retomar o Fôlego").unwrap_err(), "vida_cheia");
    n.agir(Papel::Mestre, 1, AcaoPersonagem::Dano { n: 10, critico: false }, &mut seis).unwrap();
    usar(&mut n, "Retomar o Fôlego").unwrap();
    assert_eq!((inteiro(p(&n, 1), "ferimento"), p(&n, 1)["gastos"]["Retomar o Fôlego"].clone()), (3, json!(1)));
    assert_eq!(usar(&mut n, "Fúria").unwrap_err(), "sem_bonus");
    assert_eq!(usar(&mut n, "Centelha Divina").unwrap_err(), "sem_bonus".replace("bonus", "uso").as_str());
}

#[test]
fn desfazer_volta_so_o_que_a_acao_mudou() {
    let mut n = armada(json!({}));
    assert_eq!(n.desfazer().unwrap_err(), "nada_para_desfazer");
    n.comecar_acao();
    n.atacar(ANA, com("Espada", 3), &mut |l| if l == 20 { 12 } else { 6 }).unwrap();
    assert!(n.fechar_acao(Some("Espada de Bruna".into())) && ferida(&n, 3) == 10);
    n.agir(ANA, 1, AcaoPersonagem::Anotacoes { texto: "lembrar".into() }, &mut seis).unwrap();
    assert_eq!(n.ultima_acao(), Some("Espada de Bruna"));
    // A mesa descansou e acordou: a ação volta do banco.
    let guardada = n.acao_para_guardar().unwrap();
    n.historico = Default::default();
    assert_eq!(n.ultima_acao(), None);
    n.devolver_acao(&guardada);
    n.desfazer().unwrap();
    assert_eq!((ferida(&n, 3), n.combate().unwrap().acao, texto(p(&n, 1), "anotacoes")), (0, String::new(), "lembrar"));
    // O que a ficha não tinha some de novo: um campo nulo derruba a tela.
    let antes = p(&n, 1).clone();
    assert!(antes.get("condicoes").is_none());
    n.comecar_acao();
    n.agir(Papel::Mestre, 1, AcaoPersonagem::Condicao { nome: "Caído".into() }, &mut seis).unwrap();
    assert!(n.fechar_acao(Some("Caído".into())) && *p(&n, 1) != antes);
    n.desfazer().unwrap();
    assert_eq!(*p(&n, 1), antes);
    // Recusada no meio, volta tudo.
    n.comecar_acao();
    n.agir(Papel::Mestre, 1, AcaoPersonagem::Dano { n: 3, critico: false }, &mut seis).unwrap();
    n.largar_acao();
    assert_eq!(inteiro(p(&n, 1), "ferimento"), 0);
}

#[test]
fn ficha_fechada_deixa_so_o_que_e_do_jogo() {
    let mut n = mesa();
    n.mudar("personagem", 1, |p| p["ficha"]["equipamento"] = json!(["Adaga"]));
    let mut f = p(&n, 1)["ficha"].clone();
    f["pv"] = 999.into();
    f["ataques"] = json!([["Adaga", "+4", "1d4+2 perfurante", ""], ["Canhão", "+30", "20d12", ""]]);
    n.agir(ANA, 1, AcaoPersonagem::Ficha { ficha: f }, &mut seis).unwrap();
    assert_eq!((p(&n, 1)["ficha"]["pv"].clone(), p(&n, 1)["ficha"]["ataques"].clone()), (json!(20), json!([["Adaga", "+4", "1d4+2 perfurante", ""]])));
}
