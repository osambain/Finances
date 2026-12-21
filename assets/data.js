// =====================================================================
// DONNÉES FINANCES — ÉTAT INITIAL
// Ce fichier est ensuite généré automatiquement depuis le site web
// (ne le modifier qu'en toute première installation).
// =====================================================================

window.FINANCES = {
  version: 1,
  dateMaj: "",
  // Empreinte SHA-256 du code responsable (définie à la première utilisation)
  codeAdminHash: "",
  // Comptes autorisés : { nom, codeHash } — les codes ne sont JAMAIS en clair
  visiteurs: [],
  // Comptes bancaires : { id, nom, banque, type: "courant"|"epargne"|"investissement",
  //                      soldeInitial, taux (livrets, % annuel) }
  comptes: [],
  // Mouvements : { id, date, compte, type: "depense"|"revenu"|"virement",
  //                categorie, libelle, montant, compteCible (virements) }
  mouvements: [],
  // Valorisation des investissements : { id, compte, date, montant }
  valeurs: [],
  // Pierres tombales : identifiants supprimés (ne jamais ressusciter)
  suppr: []
};
