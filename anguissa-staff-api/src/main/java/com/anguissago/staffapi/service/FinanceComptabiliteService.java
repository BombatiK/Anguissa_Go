package com.anguissago.staffapi.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.anguissago.staffapi.models.AbonnementEntity;
import com.anguissago.staffapi.models.ClientEntity;
import com.anguissago.staffapi.models.MouvementFinanceMensuelEntity;
import com.anguissago.staffapi.models.PackageTarifEntity;
import com.anguissago.staffapi.models.PrestataireEntity;
import com.anguissago.staffapi.models.TransitPartenaireEntity;
import com.anguissago.staffapi.repository.AbonnementRepository;
import com.anguissago.staffapi.repository.MouvementFinanceMensuelRepository;
import com.anguissago.staffapi.repository.PackageTarifRepository;
import com.anguissago.staffapi.repository.PrestataireRepository;
import com.anguissago.staffapi.repository.TransitPartenaireRepository;

import jakarta.annotation.PostConstruct;

@Service
public class FinanceComptabiliteService {

    private static final Map<String, BigDecimal> TARIFS_DEFAUT_FCFA = Map.of(
            "Starter", BigDecimal.valueOf(10000),
            "Medium", BigDecimal.valueOf(12500),
            "Large", BigDecimal.valueOf(15000),
            "Extra-Large", BigDecimal.valueOf(20000)
    );

    private final PackageTarifRepository packageTarifRepository;
    private final PrestataireRepository prestataireRepository;
    private final MouvementFinanceMensuelRepository mouvementRepository;
    private final AbonnementRepository abonnementRepository;
    private final TransitPartenaireRepository transitPartenaireRepository;

    public FinanceComptabiliteService(
            PackageTarifRepository packageTarifRepository,
            PrestataireRepository prestataireRepository,
            MouvementFinanceMensuelRepository mouvementRepository,
            AbonnementRepository abonnementRepository,
            TransitPartenaireRepository transitPartenaireRepository) {
        this.packageTarifRepository = packageTarifRepository;
        this.prestataireRepository = prestataireRepository;
        this.mouvementRepository = mouvementRepository;
        this.abonnementRepository = abonnementRepository;
        this.transitPartenaireRepository = transitPartenaireRepository;
    }

    @PostConstruct
    @Transactional
    public void initTarifsParDefaut() {
        TARIFS_DEFAUT_FCFA.forEach((profil, montant) -> {
            if (packageTarifRepository.findByProfilOffreIgnoreCase(profil).isEmpty()) {
                PackageTarifEntity entity = new PackageTarifEntity();
                entity.setProfilOffre(profil);
                entity.setMontantFcfa(montant);
                packageTarifRepository.save(entity);
            }
        });
    }

    public List<PackageTarifEntity> getAllTarifs() {
        return packageTarifRepository.findAll();
    }

    @Transactional
    public PackageTarifEntity mettreAJourTarifPackage(String profilOffre, BigDecimal nouveauMontantFcfa) {
        if (nouveauMontantFcfa == null || nouveauMontantFcfa.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Le montant du package en FCFA doit être positif ou nul.");
        }
        PackageTarifEntity tarif = packageTarifRepository.findByProfilOffreIgnoreCase(profilOffre.trim())
                .orElseGet(() -> {
                    PackageTarifEntity created = new PackageTarifEntity();
                    created.setProfilOffre(profilOffre.trim());
                    return created;
                });
        tarif.setMontantFcfa(nouveauMontantFcfa.setScale(2, RoundingMode.HALF_UP));
        return packageTarifRepository.save(tarif);
    }

    public BigDecimal getMontantPackageFcfa(String profilOffre) {
        if (profilOffre != null && !profilOffre.isBlank()) {
            var found = packageTarifRepository.findByProfilOffreIgnoreCase(profilOffre.trim());
            if (found.isPresent()) {
                return found.get().getMontantFcfa();
            }
            for (var entry : TARIFS_DEFAUT_FCFA.entrySet()) {
                if (entry.getKey().equalsIgnoreCase(profilOffre.trim())) {
                    return entry.getValue();
                }
            }
        }
        return BigDecimal.valueOf(10000);
    }

    @Transactional
    public PrestataireEntity mettreAJourPourcentagePrestataire(Long prestataireId, BigDecimal nouveauPourcentage) {
        if (nouveauPourcentage == null
                || nouveauPourcentage.compareTo(BigDecimal.ZERO) < 0
                || nouveauPourcentage.compareTo(BigDecimal.valueOf(100)) > 0) {
            throw new IllegalArgumentException("Le pourcentage de commission doit être compris entre 0 et 100.");
        }
        PrestataireEntity prestataire = prestataireRepository.findById(prestataireId)
                .orElseThrow(() -> new IllegalArgumentException("Prestataire introuvable : " + prestataireId));
        prestataire.setPourcentageCommission(nouveauPourcentage.setScale(2, RoundingMode.HALF_UP));
        return prestataireRepository.save(prestataire);
    }

    @SuppressWarnings("null")
    @Transactional
    public MouvementFinanceMensuelEntity enregistrerCreationClient(
            ClientEntity client,
            AbonnementEntity abonnement,
            boolean encaissementDiffere) {
        return enregistrerMouvementClient(client, abonnement, encaissementDiffere, "CREATION_NOUVEAU_CLIENT");
    }

    @SuppressWarnings("null")
    @Transactional
    public MouvementFinanceMensuelEntity enregistrerRenouvellement(ClientEntity client, AbonnementEntity abonnement) {
        return enregistrerMouvementClient(client, abonnement, false, "RENOUVELLEMENT_ABO");
    }

    @SuppressWarnings("null")
    @Transactional
    public MouvementFinanceMensuelEntity enregistrerOperationClient(
            ClientEntity client,
            AbonnementEntity abonnement,
            boolean encaissementDiffere) {
        return enregistrerMouvementClient(client, abonnement, encaissementDiffere, "RENOUVELLEMENT_ABO");
    }

    @SuppressWarnings("null")
    private MouvementFinanceMensuelEntity enregistrerMouvementClient(
            ClientEntity client,
            AbonnementEntity abonnement,
            boolean encaissementDiffere,
            String codeOrigine) {

        String profil = (abonnement != null && abonnement.getProfilOffre() != null && !abonnement.getProfilOffre().isBlank())
                ? abonnement.getProfilOffre().trim()
                : "Starter";

        BigDecimal montantBrut = getMontantPackageFcfa(profil).setScale(2, RoundingMode.HALF_UP);
        boolean estPrestataire = client != null
                && "PRESTATAIRE".equalsIgnoreCase(client.getSourceType())
                && client.getPrestataireId() != null;
        String sourceType = estPrestataire ? "PRESTATAIRE" : "PROMOTEUR";

        BigDecimal tauxCommission = BigDecimal.ZERO;
        BigDecimal partPrestataire = BigDecimal.ZERO;
        BigDecimal partPromoteur = montantBrut;
        Long prestataireId = null;
        String beneficiaire = "Promoteur";

        if (estPrestataire) {
            PrestataireEntity prestataire = prestataireRepository.findById(client.getPrestataireId()).orElse(null);
            if (prestataire != null) {
                prestataireId = prestataire.getId();
                beneficiaire = (prestataire.getNom() != null && !prestataire.getNom().isBlank())
                        ? prestataire.getNom().trim()
                        : "Promoteur";
                tauxCommission = prestataire.getPourcentageCommission() != null
                        ? prestataire.getPourcentageCommission().max(BigDecimal.ZERO).min(BigDecimal.valueOf(100))
                        : BigDecimal.ZERO;
                partPrestataire = montantBrut
                        .multiply(tauxCommission)
                        .divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
                partPromoteur = montantBrut.subtract(partPrestataire).max(BigDecimal.ZERO);
            }
        }

        if (abonnement != null) {
            abonnement.setMontantPackage(montantBrut);
            abonnement.setPartPrestataire(partPrestataire);
            abonnement.setPartPromoteur(partPromoteur);
            abonnementRepository.save(abonnement);
        }

        String mois = YearMonth.now().toString();
        String nomComplet = client != null
                ? ((client.getNom() != null ? client.getNom().trim() : "") + " "
                + (client.getPrenom() != null ? client.getPrenom().trim() : "")).trim()
                : "Client";

        String libelleOrigine = "CREATION_NOUVEAU_CLIENT".equals(codeOrigine)
                ? "Création nouveau client"
                : "Renouvellement Abo";
        if (encaissementDiffere) {
            libelleOrigine += " (Encaissement différé)";
        }

        String libelleClient = (nomComplet.isBlank() ? "Client" : nomComplet) + " — " + libelleOrigine;

        MouvementFinanceMensuelEntity mouvement = new MouvementFinanceMensuelEntity();
        mouvement.setMoisComptable(mois);
        mouvement.setClientId(client != null ? client.getId() : null);
        mouvement.setClientNom(libelleClient);
        mouvement.setAbonnementId(abonnement != null ? abonnement.getId() : null);
        mouvement.setProfilOffre(profil);
        mouvement.setSourceType(sourceType);
        mouvement.setPrestataireId(prestataireId);
        mouvement.setPrestataireNom(beneficiaire);
        mouvement.setTauxCommission(tauxCommission);
        mouvement.setMontantBrutFcfa(encaissementDiffere ? BigDecimal.ZERO : montantBrut);
        mouvement.setPartPrestataireFcfa(encaissementDiffere ? BigDecimal.ZERO : partPrestataire);
        mouvement.setPartPromoteurFcfa(encaissementDiffere ? BigDecimal.ZERO : partPromoteur);
        mouvement.setDateOperation(LocalDateTime.now());

        return mouvementRepository.save(mouvement);
    }

    @Transactional
    public TransitPartenaireEntity enregistrerTransit(TransitPartenaireEntity transit) {
        if (transit.getPrestataireId() == null) {
            throw new IllegalArgumentException("prestataireId est obligatoire.");
        }
        PrestataireEntity prestataire = prestataireRepository.findById(transit.getPrestataireId())
                .orElseThrow(() -> new IllegalArgumentException("Prestataire introuvable."));

        String mois = (transit.getMoisComptable() != null && !transit.getMoisComptable().isBlank())
                ? transit.getMoisComptable().trim()
                : YearMonth.now().toString();

        String type = transit.getTypeMouvement() != null
                ? transit.getTypeMouvement().trim().toUpperCase()
                : "AVANCE";

        BigDecimal montantSaisi = transit.getMontant() != null
                ? transit.getMontant().abs().setScale(2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO;

        if (montantSaisi.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Le montant de la transaction doit être strictement positif.");
        }

        Map<String, Object> resumeActuel = getResumeMensuel(mois);
        Object rawLignes = resumeActuel.get("parPrestataire");

        BigDecimal montantDuAuPrestataire = BigDecimal.ZERO;

        if (rawLignes instanceof Iterable<?> lignes) {
            for (Object item : lignes) {
                if (!(item instanceof Map<?, ?> row)) {
                    continue;
                }
                if (String.valueOf(prestataire.getId()).equals(String.valueOf(row.get("prestataireId")))) {
                    montantDuAuPrestataire = toBigDecimal(row.get("partPrestataireFcfa")).max(BigDecimal.ZERO);
                    break;
                }
            }
        }

        // Aucune limite supérieure sur les entrées d'argent venant du prestataire (VERSEMENT).
        // Seule la sortie d'avance (AVANCE) est plafonnée à ce que le promoteur doit au prestataire.
        if ("AVANCE".equals(type)) {
            if (montantSaisi.compareTo(montantDuAuPrestataire) > 0) {
                throw new IllegalArgumentException(
                        "L'avance (" + montantSaisi + " FCFA) dépasse le montant dû au prestataire ("
                                + montantDuAuPrestataire + " FCFA)."
                );
            }
        }

        transit.setMoisComptable(mois);
        transit.setPrestataireNom(prestataire.getNom());
        transit.setTypeMouvement(type);
        transit.setMontant(montantSaisi);
        if (transit.getDateOperation() == null) {
            transit.setDateOperation(LocalDateTime.now());
        }

        return transitPartenaireRepository.save(transit);
    }

    private BigDecimal toBigDecimal(Object val) {
        if (val instanceof BigDecimal bd) {
            return bd;
        }
        if (val instanceof Number num) {
            return BigDecimal.valueOf(num.doubleValue());
        }
        return BigDecimal.ZERO;
    }

    public Map<String, Object> construireResumeMensuel(String moisComptable) {
        return getResumeMensuel(moisComptable);
    }

    public Page<MouvementFinanceMensuelEntity> getMouvementsMensuels(String moisComptable, Pageable pageable) {
        return mouvementRepository.findByMoisComptable(moisComptable, pageable);
    }

    private Map<String, Object> creerLignePrestataire(Long id, String nom, BigDecimal taux) {
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("prestataireId", id);
        row.put("prestataireNom", nom != null ? nom : ("Prestataire #" + id));
        row.put("tauxCommission", taux != null ? taux : BigDecimal.ZERO);
        row.put("nbRenouvellements", 0);
        row.put("montantBrutFcfa", BigDecimal.ZERO);
        row.put("partPrestataireFcfa", BigDecimal.ZERO);
        row.put("montantVerseFcfa", BigDecimal.ZERO);
        row.put("resteAPayerFcfa", BigDecimal.ZERO);
        row.put("partPromoteurFcfa", BigDecimal.ZERO);
        return row;
    }

    public Map<String, Object> getResumeMensuel(String moisComptable) {
        String cibleMois = (moisComptable != null && !moisComptable.isBlank())
                ? moisComptable.trim()
                : YearMonth.now().toString();

        List<PrestataireEntity> tousPrestataires = prestataireRepository.findAll();
        List<MouvementFinanceMensuelEntity> mouvements =
                mouvementRepository.findByMoisComptableOrderByDateOperationDesc(cibleMois);
        List<TransitPartenaireEntity> transits =
                transitPartenaireRepository.findByMoisComptableOrderByDateOperationDescIdDesc(cibleMois);

        Map<String, Map<String, Object>> parPrestataire = new LinkedHashMap<>();
        Map<Long, PrestataireEntity> prestataireById = new LinkedHashMap<>();

        for (PrestataireEntity pr : tousPrestataires) {
            if (pr.getId() != null) {
                prestataireById.put(pr.getId(), pr);
                parPrestataire.putIfAbsent(
                        String.valueOf(pr.getId()),
                        creerLignePrestataire(pr.getId(), pr.getNom(), pr.getPourcentageCommission())
                );
            }
        }

        BigDecimal totalBrut = BigDecimal.ZERO;
        BigDecimal totalPromoteur = BigDecimal.ZERO;
        BigDecimal totalPrestataires = BigDecimal.ZERO;

        for (MouvementFinanceMensuelEntity m : mouvements) {
            BigDecimal mBrut = m.getMontantBrutFcfa() != null ? m.getMontantBrutFcfa() : BigDecimal.ZERO;
            BigDecimal mPromo = m.getPartPromoteurFcfa() != null ? m.getPartPromoteurFcfa() : BigDecimal.ZERO;
            BigDecimal mPrest = m.getPartPrestataireFcfa() != null ? m.getPartPrestataireFcfa() : BigDecimal.ZERO;

            totalBrut = totalBrut.add(mBrut);
            totalPromoteur = totalPromoteur.add(mPromo);
            totalPrestataires = totalPrestataires.add(mPrest);

            if ("PRESTATAIRE".equals(m.getSourceType()) && m.getPrestataireId() != null) {
                String key = String.valueOf(m.getPrestataireId());
                PrestataireEntity prRef = prestataireById.get(m.getPrestataireId());
                BigDecimal tauxCourant = prRef != null && prRef.getPourcentageCommission() != null
                        ? prRef.getPourcentageCommission()
                        : (m.getTauxCommission() != null ? m.getTauxCommission() : BigDecimal.ZERO);
                String nomPrest = prRef != null && prRef.getNom() != null
                        ? prRef.getNom()
                        : (m.getPrestataireNom() != null ? m.getPrestataireNom() : "Prestataire");

                Map<String, Object> agg = parPrestataire.computeIfAbsent(
                        key,
                        k -> creerLignePrestataire(m.getPrestataireId(), nomPrest, tauxCourant)
                );

                agg.put("prestataireNom", nomPrest);
                agg.put("tauxCommission", tauxCourant);
                agg.put("nbRenouvellements", ((Integer) agg.get("nbRenouvellements")) + 1);
                agg.put("montantBrutFcfa", ((BigDecimal) agg.get("montantBrutFcfa")).add(mBrut));
                agg.put("partPrestataireFcfa", ((BigDecimal) agg.get("partPrestataireFcfa")).add(mPrest));
                agg.put("partPromoteurFcfa", ((BigDecimal) agg.get("partPromoteurFcfa")).add(mPromo));
            }
        }

        for (TransitPartenaireEntity t : transits) {
            if (t.getPrestataireId() == null) {
                continue;
            }
            String key = String.valueOf(t.getPrestataireId());
            PrestataireEntity prRef = prestataireById.get(t.getPrestataireId());
            BigDecimal tauxCourant = prRef != null && prRef.getPourcentageCommission() != null
                    ? prRef.getPourcentageCommission()
                    : BigDecimal.ZERO;
            String nomPrest = prRef != null && prRef.getNom() != null
                    ? prRef.getNom()
                    : (t.getPrestataireNom() != null ? t.getPrestataireNom() : "Prestataire");

            Map<String, Object> agg = parPrestataire.computeIfAbsent(
                    key,
                    k -> creerLignePrestataire(t.getPrestataireId(), nomPrest, tauxCourant)
            );

            BigDecimal montantAbs = t.getMontant() != null ? t.getMontant().abs() : BigDecimal.ZERO;
            BigDecimal partDue = (BigDecimal) agg.get("partPrestataireFcfa");
            BigDecimal reverse = (BigDecimal) agg.get("montantVerseFcfa");
            BigDecimal partPromoRow = (BigDecimal) agg.get("partPromoteurFcfa");

            String type = t.getTypeMouvement() != null ? t.getTypeMouvement().trim().toUpperCase() : "";

            if ("VERSEMENT".equals(type) || "VERSEMENT_ANTICIPE".equals(type)) {
                reverse = reverse.add(montantAbs);
                partPromoRow = partPromoRow.add(montantAbs);
                totalPromoteur = totalPromoteur.add(montantAbs);
            } else if ("AVANCE".equals(type)) {
                partDue = partDue.subtract(montantAbs);
                partPromoRow = partPromoRow.subtract(montantAbs);
                totalPrestataires = totalPrestataires.subtract(montantAbs);
                totalPromoteur = totalPromoteur.subtract(montantAbs);
            }

            agg.put("partPrestataireFcfa", partDue);
            agg.put("montantVerseFcfa", reverse);
            agg.put("resteAPayerFcfa", partDue);
            agg.put("partPromoteurFcfa", partPromoRow);
        }

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("moisComptable", cibleMois);
        result.put("devise", "FCFA");
        result.put("nbRenouvellements", mouvements.size() + transits.size());
        result.put("montantBrutTotalFcfa", totalBrut);
        result.put("partPromoteurTotalFcfa", totalPromoteur);
        result.put("partPrestatairesTotalFcfa", totalPrestataires);
        result.put("parPrestataire", parPrestataire.values());
        result.put("mouvements", mouvements);
        result.put("transits", transits);
        return result;
    }
}