// The list opened by each indicator is also the source of its displayed total.
export function pilotIndicators(sets, date, period) {
  const indicators = [];
  function add(key, module, label, detail, match, amount) {
    if (!Array.isArray(sets[module])) return;
    const rows = sets[module].filter(match);
    const value = amount ? rows.reduce((total, row) => total + amount(row), 0) : rows.length;
    indicators.push({key, module, label, detail, rows, value, currency: !!amount});
  }
  const month = row => !!period && row.date?.slice(0,7) === period;
  const amount = row => Number(row.amount) || 0;
  add('income','transactions','Recettes',period,r=>month(r)&&r.type==='Recette',amount);
  add('outgoing','transactions','Dépenses',period,r=>month(r)&&r.type==='Dépense',amount);
  add('net','transactions','Flux net',period,r=>month(r)&&['Recette','Dépense'].includes(r.type),
    r=>r.type==='Recette'?amount(r):-amount(r));
  add('staff','employees','Collaborateurs actifs','Annuaire AOS',r=>r.status==='Actif');
  add('today','attendance','Pointages du jour',date,r=>r.date===date&&r.arrival);
  add('pending','expenses','Dépenses en attente','Circuit de validation',
    r=>['À contrôler','PDG à valider','Approuvée'].includes(r.status));
  add('due','invoices','Créances ouvertes','Factures émises',
    r=>['Émise','Partiellement payée'].includes(r.status)&&amount(r)>Number(r.paid||0),
    r=>amount(r)-Number(r.paid||0));
  add('customers','clients','Clients actifs','Portefeuille',r=>r.status==='Actif');
  add('leave','leaves','Congés en attente','Suivi RH',r=>['Avis responsable','Contrôle RH'].includes(r.status));
  add('goals','objectives','Objectifs suivis',period,r=>!!period&&r.period===period);
  return indicators;
}
