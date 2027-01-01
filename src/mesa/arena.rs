//! O que o site faz sozinho para a mesa andar: abrir a luta, pôr as peças no mapa,
//! devolver a música e receber o personagem que o jogador criou.

use super::*;

const PERSONAGENS_POR_JOGADOR: usize = 6;

/// Onde a luta acontece. Os pontos são sugestões: cada peça vai para a casa livre mais próxima.
#[derive(Serialize, Deserialize, Clone, Copy, Default, Debug)]
#[serde(default)]
pub struct Arena {
    pub mapa: Id,
    pub grupo: [f64; 2],
    pub inimigos: [f64; 2],
}

#[derive(Deserialize, Debug)]
pub struct NovoPersonagem {
    pub nome: String,
    #[serde(default)]
    pub epiteto: String,
    #[serde(default)]
    pub cor: String,
    pub ficha: Value,
}

impl Nucleo {
    // ---------- iniciativa ----------

    fn sem_jogador(&self, p: &Participante) -> bool {
        p.personagem.is_none_or(|id| self.doc("personagem", id).is_none_or(|x| texto(x, "dono").is_empty()))
    }
    /// Por quem tem ficha, vale o que a classe e os talentos dão.
    pub(super) fn rolar_iniciativas(&self, k: &mut Combate, todos: bool, dado: Dado) {
        for i in 0..k.participantes.len() {
            let p = &k.participantes[i];
            if p.iniciativa.is_some() || !(todos || self.sem_jogador(p)) {
                continue;
            }
            let (bonus, vantagem) = match p.personagem.and_then(|id| self.doc("personagem", id)) {
                Some(x) => self.iniciativa_de(x),
                None => (inteiro(&p.ficha, "iniciativa"), false),
            };
            let mut n = dado(20);
            if vantagem {
                n = n.max(dado(20));
            }
            k.participantes[i].iniciativa = Some(n as i32 + bonus);
        }
    }
    pub(super) fn abrir_luta(&self, k: &mut Combate) {
        k.ordenar();
        (k.rodada, k.vez) = (0, 0);
        if !self.passar(k) {
            k.rodada = 1;
        }
    }
    pub(super) fn abrir_se_todos_rolaram(&self, k: &mut Combate) {
        if k.sozinho && k.rodada == 0 && !k.participantes.is_empty() && k.participantes.iter().all(|p| p.iniciativa.is_some()) {
            self.abrir_luta(k);
        }
    }
    /// Quem chega com a luta em andamento já rola e entra no lugar certo.
    pub(super) fn entrar_na_ordem(&self, k: &mut Combate, dado: Dado) {
        if !k.sozinho {
            return;
        }
        let novos: HashSet<Id> = k.participantes.iter().filter(|p| p.iniciativa.is_none()).map(|p| p.id).collect();
        self.rolar_iniciativas(k, k.rodada > 0, dado);
        if k.rodada > 0 {
            // Só quem chegou procura lugar: a ordem que o mestre arrumou à mão continua.
            let (chegaram, ficaram): (Vec<_>, Vec<_>) = std::mem::take(&mut k.participantes).into_iter().partition(|p| novos.contains(&p.id));
            k.participantes = ficaram;
            for p in chegaram {
                let i = k.participantes.iter().position(|x| x.iniciativa < p.iniciativa).unwrap_or(k.participantes.len());
                k.participantes.insert(i, p);
            }
        }
    }

    // ---------- peças ----------

    /// Põe no mapa da luta quem ainda não está nele. Peças que o mestre já tinha preparado são aproveitadas.
    pub(super) fn por_no_mapa(&mut self, k: &Combate) {
        let Some(arena) = k.arena else { return };
        let Some(imagem) = self.doc("imagem", arena.mapa) else { return };
        let (desenho, prop) = (Desenho::de(&imagem["desenho"]), Self::prop(imagem));
        let mut ocupadas: Vec<([f64; 2], f64)> = vec![];
        let mut soltas: Vec<(Id, Value)> = vec![];
        let mut presentes: Vec<(&str, Id)> = vec![];
        for (id, p) in self.todos("peca").filter(|(_, p)| id_em(p, "mapa") == Some(arena.mapa)) {
            ocupadas.push(([numero(p, "x"), numero(p, "y")], numero(p, "casas").max(1.0)));
            match (id_em(p, "personagem"), id_em(p, "participante")) {
                (Some(x), _) => presentes.push(("personagem", x)),
                (_, Some(x)) => presentes.push(("participante", x)),
                // Quem ainda espera noutra sala não entra nesta luta.
                _ if p["espera"] == true => {}
                _ => soltas.push((id, p.clone())),
            }
        }
        // A mais perto de onde a luta começa vem primeiro: pode haver iguais noutra sala.
        soltas.sort_by(|(_, a), (_, b)| {
            let longe = |p: &Value| (numero(p, "x") - arena.inimigos[0]).hypot((numero(p, "y") - arena.inimigos[1]) * prop);
            longe(a).total_cmp(&longe(b))
        });
        // Com paredes, só serve onde se chega andando a partir do grupo: assim ninguém nasce dentro da rocha.
        let muro = Muro::de(&desenho.paredes, prop);
        let grupo = self.todos("peca").find(|(_, p)| id_em(p, "mapa") == Some(arena.mapa) && id_em(p, "personagem").is_some());
        let chao = muro.as_ref().map(|m| m.alcance(grupo.map_or(arena.grupo, |(_, p)| [numero(p, "x"), numero(p, "y")])));
        let no_chao = |v: [f64; 2]| muro.as_ref().zip(chao.as_ref()).is_none_or(|(m, c)| c.contains(&m.casa(v)));
        let mut proxima = self.todos("peca").map(|(id, _)| id).max().unwrap_or(0) + 1;
        for p in &k.participantes {
            let (tipo, id) = p.personagem.map_or(("participante", p.id), |x| ("personagem", x));
            if presentes.contains(&(tipo, id)) {
                continue;
            }
            if p.personagem.is_none()
                && let Some(i) = soltas.iter().position(|(_, s)| mesma_criatura(s, &p.ficha))
            {
                let (peca, _) = soltas.remove(i);
                self.mudar("peca", peca, |v| (v["participante"], v["revelada"]) = (p.id.into(), true.into()));
                continue;
            }
            let casas = inteiro(&p.ficha, "casas").clamp(1, 4);
            let do_grupo = p.personagem.is_some() || texto(&p.ficha, "lado") == "Aliado";
            let perto_de = if do_grupo { arena.grupo } else { arena.inimigos };
            // Ninguém nasce dentro da névoa: o jogador não conseguiria sair de lá, nem ver quem ataca.
            let vaga = |na_nevoa: bool| desenho.grade.vaga(perto_de, f64::from(casas), prop, &ocupadas, |v| no_chao(v) && (na_nevoa || desenho.aberto(v, prop)));
            let [x, y] = vaga(false).or_else(|| vaga(true)).unwrap_or(perto_de);
            ocupadas.push(([x, y], f64::from(casas)));
            let mut nova = json!({ "mapa": arena.mapa, "x": x, "y": y, "casas": casas, "revelada": true });
            nova[tipo] = id.into();
            self.por("peca", proxima, nova);
            proxima += 1;
        }
    }

    /// Se ainda toca a música da luta (ou a de uma fase dela), volta a de antes, ou o silêncio.
    pub(super) fn voltar_musica(&mut self, k: &Combate, agora: i64) {
        let clima = |m: &Value| id_em(m, "clima");
        let Some(tocando) = self.doc("som", 0).and_then(|s| clima(&s["musica"])) else { return };
        let das_fases = k.participantes.iter().flat_map(|p| lista(&p.ficha, "fases")).filter_map(clima);
        if k.clima.into_iter().chain(das_fases).any(|c| c == tocando) && clima(&k.musica_antes) != Some(tocando) {
            let mut antes = k.musica_antes.clone();
            if antes.is_object() {
                antes["inicio"] = agora.into();
            }
            self.mudar("som", 0, |s| s["musica"] = antes);
        }
    }

    // ---------- personagem criado pelo jogador ----------

    /// Um de cada vez: quem já tem personagem vivo pede outro ao mestre.
    pub(super) fn pode_criar_personagem(&self, nome: &str) -> bool {
        let meus: Vec<&Value> = self.todos("personagem").map(|x| x.1).filter(|p| texto(p, "dono") == nome).collect();
        self.config("criar_personagem").as_bool().unwrap_or(true) && meus.len() < PERSONAGENS_POR_JOGADOR && meus.iter().all(|p| Self::morto(p))
    }
    pub fn criar_personagem(&mut self, dono: &str, novo: NovoPersonagem, agora: i64) -> Resposta {
        if !self.pode_criar_personagem(dono) {
            return Err(SEM_PERMISSAO);
        }
        let limpo = |t: &str, n: usize| t.trim().chars().filter(|c| !c.is_control()).take(n).collect::<String>();
        let nome = limpo(&novo.nome, 60);
        let cor_vale = novo.cor.len() == 7 && novo.cor.starts_with('#') && novo.cor[1..].chars().all(|c| c.is_ascii_hexdigit());
        if nome.is_empty() || !novo.ficha.is_object() || novo.ficha.to_string().len() > 60_000 {
            return Err("pedido_invalido");
        }
        // Os navegadores numeram do mesmo jeito: milissegundos vezes mil.
        let mut id = agora * 1000;
        while self.doc("personagem", id).is_some() {
            id += 1;
        }
        let nivel = inteiro(self.doc("config", 0).unwrap_or(&Value::Null), "nivel").clamp(1, 20);
        let mut p = json!({
            "nome": nome, "epiteto": limpo(&novo.epiteto, 80), "dono": dono, "nivel": nivel, "ficha": novo.ficha,
            "ferimento": 0, "condicoes": [], "gastos": {}, "editavel": false,
        });
        if cor_vale {
            p["cor"] = novo.cor.into();
        }
        self.por("personagem", id, p);
        Ok(Feito { avisos: vec![format!("{dono} criou o personagem {nome}")], ..Default::default() })
    }
}

/// A peça solta foi preparada para esta criatura? Peças antigas só têm o nome, às vezes com número.
fn mesma_criatura(peca: &Value, ficha: &Value) -> bool {
    if let Some(c) = id_em(peca, "criatura") {
        return id_em(ficha, "criatura") == Some(c);
    }
    let base = |t: &str| t.trim_end_matches(|c: char| c.is_ascii_digit()).trim().to_lowercase();
    let nome = base(texto(peca, "nome"));
    !nome.is_empty() && !peca["lado"].is_null() && ["nome", "nome_publico"].iter().any(|c| base(texto(ficha, c)) == nome)
}
