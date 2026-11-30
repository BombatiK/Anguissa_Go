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

    @SuppressWarnings("null")
    @Transactional
    public MouvementFinanceMensuelEntity enregistrerRenouvellement(ClientEntity client, AbonnementEntity abonnement) {
        String profil = (abonnement.getProfilOffre() != null && !abonnement.getProfilOffre().isBlank())
                ? abonnement.getProfilOffre().trim()
                : "Starter";

        BigDecimal montantBrut = getMontantPackageFcfa(profil).setScale(2, RoundingMode.HALF_UP);
        String sourceType = "PRESTATAIRE".equalsIgnoreCase(client.getSourceType())
                ? "PRESTATAIRE"
                : "PROMOTEUR";

        BigDecimal tauxCommission = BigDecimal.ZERO;
        BigDecimal partPrestataire = BigDecimal.ZERO;
        Long prestataireId = null;
        String prestataireNom = null;

        if ("PRESTATAIRE".equals(sourceType) && client.getPrestataireId() != null) {
            PrestataireEntity prestataire = prestataireRepository.findById(client.getPrestataireId()).orElse(null);
            if (prestataire != null && prestataire.getPourcentageCommission() != null) {
                prestataireId = prestataire.getId();
                prestataireNom = prestataire.getNom();
                tauxCommission = prestataire.getPourcentageCommission().max(BigDecimal.ZERO).min(BigDecimal.valueOf(100));
                partPrestataire = montantBrut
                        .multiply(tauxCommission)
                        .divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
            }
        }

        BigDecimal partPromoteur = montantBrut.subtract(partPrestataire).max(BigDecimal.ZERO);

        abonnement.setMontantPackage(montantBrut);
        abonnement.setPartPrestataire(partPrestataire);
        abonnement.setPartPromoteur(partPromoteur);
        abonnementRepository.save(abonnement);

        String mois = YearMonth.now().toString(); // YYYY-MM
        String nomComplet = ((client.getNom() != null ? client.getNom().trim() : "") + " "
                + (client.getPrenom() != null ? client.getPrenom().trim() : "")).trim();

        MouvementFinanceMensuelEntity mouvement = new MouvementFinanceMensuelEntity();
        mouvement.setMoisComptable(mois);
        mouvement.setClientId(client.getId());
        mouvement.setClientNom(nomComplet.isBlank() ? "Client" : nomComplet);
        mouvement.setAbonnementId(abonnement.getId());
        mouvement.setProfilOffre(profil);
        mouvement.setSourceType(sourceType);
        mouvement.setPrestataireId(prestataireId);
        mouvement.setPrestataireNom(prestataireNom);
        mouvement.setTauxCommission(tauxCommission);
        mouvement.setMontantBrutFcfa(montantBrut);
        mouvement.setPartPrestataireFcfa(partPrestataire);
        mouvement.setPartPromoteurFcfa(partPromoteur);
        mouvement.setDateOperation(LocalDateTime.now());

        return mouvementRepository.save(mouvement);
    }

    public Map<String, Object> construireResumeMensuel(String moisComptable) {
        return getResumeMensuel(moisComptable);
    }

    public Page<MouvementFinanceMensuelEntity> getMouvementsMensuels(String moisComptable, Pageable pageable) {
        return mouvementRepository.findByMoisComptable(moisComptable, pageable);
    }

    public Map<String, Object> getResumeMensuel(String moisComptable) {
        String cibleMois = (moisComptable != null && !moisComptable.isBlank())
                ? moisComptable.trim()
                : YearMonth.now().toString();

        List<MouvementFinanceMensuelEntity> mouvements =
                mouvementRepository.findByMoisComptableOrderByDateOperationDesc(cibleMois);

        List<TransitPartenaireEntity> transits =
                transitPartenaireRepository.findByMoisComptableOrderByDateOperationDescIdDesc(cibleMois);

        Map<Long, BigDecimal> avancesParPrestataire = new LinkedHashMap<>();
        for (TransitPartenaireEntity t : transits) {
            if (t.getPrestataireId() != null && "VERSEMENT_ANTICIPE".equalsIgnoreCase(t.getTypeMouvement())) {
                BigDecimal montantTransit = t.getMontant() != null ? t.getMontant() : BigDecimal.ZERO;
                avancesParPrestataire.merge(t.getPrestataireId(), montantTransit, BigDecimal::add);
            }
        }

        BigDecimal totalBrut = BigDecimal.ZERO;
        BigDecimal totalPromoteur = BigDecimal.ZERO;
        BigDecimal totalPrestataires = BigDecimal.ZERO;

        Map<String, Map<String, Object>> parPrestataire = new LinkedHashMap<>();

        for (MouvementFinanceMensuelEntity m : mouvements) {
            totalBrut = totalBrut.add(m.getMontantBrutFcfa());
            totalPromoteur = totalPromoteur.add(m.getPartPromoteurFcfa());
            totalPrestataires = totalPrestataires.add(m.getPartPrestataireFcfa());

            if ("PRESTATAIRE".equals(m.getSourceType()) && m.getPrestataireId() != null) {
                String key = String.valueOf(m.getPrestataireId());
                Map<String, Object> agg = parPrestataire.computeIfAbsent(key, k -> {
                    BigDecimal verse = avancesParPrestataire.getOrDefault(m.getPrestataireId(), BigDecimal.ZERO);
                    Map<String, Object> row = new LinkedHashMap<>();
                    row.put("prestataireId", m.getPrestataireId());
                    row.put("prestataireNom", m.getPrestataireNom());
                    row.put("tauxCommission", m.getTauxCommission());
                    row.put("nbRenouvellements", 0);
                    row.put("montantBrutFcfa", BigDecimal.ZERO);
                    row.put("partPrestataireFcfa", BigDecimal.ZERO);
                    row.put("montantVerseFcfa", verse);
                    row.put("resteAPayerFcfa", verse.negate());
                    row.put("partPromoteurFcfa", BigDecimal.ZERO);
                    return row;
                });

                BigDecimal nouvellePart = ((BigDecimal) agg.get("partPrestataireFcfa")).add(m.getPartPrestataireFcfa());
                BigDecimal verse = (BigDecimal) agg.get("montantVerseFcfa");

                agg.put("tauxCommission", m.getTauxCommission());
                agg.put("nbRenouvellements", ((Integer) agg.get("nbRenouvellements")) + 1);
                agg.put("montantBrutFcfa", ((BigDecimal) agg.get("montantBrutFcfa")).add(m.getMontantBrutFcfa()));
                agg.put("partPrestataireFcfa", nouvellePart);
                agg.put("resteAPayerFcfa", nouvellePart.subtract(verse));
                agg.put("partPromoteurFcfa", ((BigDecimal) agg.get("partPromoteurFcfa")).add(m.getPartPromoteurFcfa()));
            }
        }

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("moisComptable", cibleMois);
        result.put("devise", "FCFA");
        result.put("nbRenouvellements", mouvements.size());
        result.put("montantBrutTotalFcfa", totalBrut);
        result.put("partPromoteurTotalFcfa", totalPromoteur);
        result.put("partPrestatairesTotalFcfa", totalPrestataires);
        result.put("parPrestataire", parPrestataire.values());
        result.put("transits", transits);
        return result;
    }
}