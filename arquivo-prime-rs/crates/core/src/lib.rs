use std::collections::{BTreeMap, BTreeSet};

use serde::{Deserialize, Serialize};

pub const MAX_QTY: u16 = 9999;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Ord, PartialOrd, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Refinement {
    Intacta,
    Excepcional,
    Impecavel,
    Radiante,
}

impl Refinement {
    pub const fn name(self) -> &'static str {
        match self {
            Self::Intacta => "intacta",
            Self::Excepcional => "excepcional",
            Self::Impecavel => "impecavel",
            Self::Radiante => "radiante",
        }
    }

    pub fn from_name(name: &str) -> Option<Self> {
        [
            Self::Intacta,
            Self::Excepcional,
            Self::Impecavel,
            Self::Radiante,
        ]
        .into_iter()
        .find(|refinement| refinement.name() == name)
    }
}

#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Inventory {
    pub pecas: BTreeMap<String, u16>,
    pub itens_concluidos: BTreeSet<String>,
    pub reliquias: BTreeMap<String, BTreeMap<Refinement, u16>>,
}

#[derive(Debug, Default, PartialEq, Eq, Serialize)]
pub struct Totals {
    pub total_pecas: usize,
    pub soma_quantidades_pecas: u64,
    pub total_reliquias: usize,
    pub soma_quantidades_reliquias: u64,
    pub total_itens_concluidos: usize,
}

impl Inventory {
    pub fn checked(mut self) -> Result<Self, &'static str> {
        for (id, &quantity) in &self.pecas {
            validate_id(id)?;
            validate_quantity(quantity)?;
        }
        for id in &self.itens_concluidos {
            validate_id(id)?;
        }
        for (id, stock) in &self.reliquias {
            validate_id(id)?;
            for &quantity in stock.values() {
                validate_quantity(quantity)?;
            }
        }
        self.pecas.retain(|_, quantity| *quantity > 0);
        self.reliquias.retain(|_, stock| {
            stock.retain(|_, quantity| *quantity > 0);
            !stock.is_empty()
        });
        Ok(self)
    }

    pub fn legacy(parts: Vec<String>) -> Result<Self, &'static str> {
        let pecas = parts
            .into_iter()
            .map(|part| (part.trim().to_owned(), 1))
            .collect();
        Self {
            pecas,
            ..Self::default()
        }
        .checked()
    }

    pub fn totals(&self) -> Totals {
        Totals {
            total_pecas: self.pecas.len(),
            soma_quantidades_pecas: self
                .pecas
                .values()
                .map(|&quantity| u64::from(quantity))
                .sum(),
            total_reliquias: self.reliquias.len(),
            soma_quantidades_reliquias: self
                .reliquias
                .values()
                .flatten()
                .map(|(_, &quantity)| u64::from(quantity))
                .sum(),
            total_itens_concluidos: self.itens_concluidos.len(),
        }
    }

    pub fn merge(&mut self, input: Self) {
        for (key, quantity) in input.pecas {
            let current = self.pecas.entry(key).or_default();
            *current = (*current).max(quantity);
        }
        self.itens_concluidos.extend(input.itens_concluidos);
        for (id, stock) in input.reliquias {
            let current = self.reliquias.entry(id).or_default();
            for (refinement, quantity) in stock {
                let entry = current.entry(refinement).or_default();
                *entry = (*entry).max(quantity);
            }
        }
    }
}

fn validate_id(id: &str) -> Result<(), &'static str> {
    if id.trim().is_empty()
        || id.len() > 512
        || id.chars().any(char::is_control)
        || matches!(id, "__proto__" | "prototype" | "constructor")
    {
        Err("Identificador inválido no inventário.")
    } else {
        Ok(())
    }
}

fn validate_quantity(value: u16) -> Result<(), &'static str> {
    if value > MAX_QTY {
        Err("Quantidade deve estar entre 0 e 9999.")
    } else {
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn merge_preserva_maior_estoque_e_nao_duplica() {
        let mut initial = Inventory::legacy(vec!["a".into(), "a".into()]).unwrap();
        let input = Inventory {
            pecas: BTreeMap::from([("a".into(), 3), ("b".into(), 1)]),
            ..Inventory::default()
        };
        initial.merge(input.clone());
        initial.merge(input.clone());
        assert_eq!(initial, input);
        assert_eq!(initial.totals().soma_quantidades_pecas, 4);
    }

    #[test]
    fn impede_identificadores_proibidos_e_quantidades_invalidas() {
        assert!(Inventory::legacy(vec!["__proto__".into()]).is_err());
        assert!(
            Inventory {
                pecas: BTreeMap::from([("a".into(), 10000)]),
                ..Inventory::default()
            }
            .checked()
            .is_err()
        );
    }
}
