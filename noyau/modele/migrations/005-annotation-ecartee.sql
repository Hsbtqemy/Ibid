-- ZOT-2 — les annotations dont on a décidé qu'elles ne sont pas des citations.
--
-- Supprimer une citation venue d'un surlignage ne suffit pas : l'import suivant la
-- recrée, puisqu'il ne connaît que la clé de l'annotation et la retrouve intacte dans
-- Zotero. Sans mémoire de la décision, le geste de l'utilisateur est défait en silence
-- au prochain passage — et c'est le pire des comportements, parce qu'il ne se voit pas.
--
-- Ce n'est PAS une suppression en cascade au sens de l'invariant 5, qui interdit
-- l'inverse : qu'une source externe emporte ce qui est à nous. Ici rien n'est touché
-- dans Zotero, l'annotation y reste entière, et c'est nous qui tenons le registre de
-- ce que nous refusons d'en faire.
--
-- La raison est gardée parce qu'une décision sans motif ne se réexamine pas : six mois
-- plus tard, « pourquoi cette annotation n'entre-t-elle pas ? » doit avoir une réponse
-- ailleurs que dans la mémoire de qui l'a écartée.
CREATE TABLE zotero_annotation_ecartee (
  -- La clé de l'annotation chez Zotero, et non un identifiant à nous : la ligne doit
  -- pouvoir exister sans qu'aucune version ne lui corresponde, puisque c'est
  -- précisément son objet.
  origin_key  TEXT PRIMARY KEY,
  raison      TEXT,
  ecartee_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;
