package com.anguissago.staffapi.controller;

import java.lang.reflect.Method;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicLong;

import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.anguissago.staffapi.repository.PrestataireRepository;

@RestController
@RequestMapping("/api/finance")
@CrossOrigin(origins = "*", maxAge = 3600)
public class FinanceMaterielController {

    private static final AtomicLong SEQUENCE = new AtomicLong(1);
    private static final List<MaterielPrisRecord> MATERIEL_STORE = new CopyOnWriteArrayList<>();

    private final PrestataireRepository prestataireRepository;

    public FinanceMaterielController(PrestataireRepository prestataireRepository) {
        this.prestataireRepository = prestataireRepository;
    }

    public record MaterielPrisRecord(
            Long id,
            Long clientId,
            Long prestataireId,
            String prestataireNom,
            String moisComptable,
            String designation,
            int quantite,
            BigDecimal prixUnitaireFcfa,
            BigDecimal totalFcfa,
            boolean rembourse,
            LocalDateTime datePrise) {
    }

    public static class CreateMaterielRequest {
        private Long clientId;
        private Long prestataireId;
        private String moisComptable;
        private String designation;
        private Integer quantite;
        private BigDecimal prixUnitaireFcfa;

        public Long getClientId() {
            return clientId;
        }

        public void setClientId(Long clientId) {
            this.clientId = clientId;
        }

        public Long getPrestataireId() {
            return prestataireId;
        }

        public void setPrestataireId(Long prestataireId) {
            this.prestataireId = prestataireId;
        }

        public String getMoisComptable() {
            return moisComptable;
        }

        public void setMoisComptable(String moisComptable) {
            this.moisComptable = moisComptable;
        }

        public String getDesignation() {
            return designation;
        }

        public void setDesignation(String designation) {
            this.designation = designation;
        }

        public Integer getQuantite() {
            return quantite;
        }

        public void setQuantite(Integer quantite) {
            this.quantite = quantite;
        }

        public BigDecimal getPrixUnitaireFcfa() {
            return prixUnitaireFcfa;
        }

        public void setPrixUnitaireFcfa(BigDecimal prixUnitaireFcfa) {
            this.prixUnitaireFcfa = prixUnitaireFcfa;
        }
    }

    public static class RemboursementMaterielRequest {
        private BigDecimal montantVerse;
        private String moisComptable;

        public BigDecimal getMontantVerse() {
            return montantVerse;
        }

        public void setMontantVerse(BigDecimal montantVerse) {
            this.montantVerse = montantVerse;
        }

        public String getMoisComptable() {
            return moisComptable;
        }

        public void setMoisComptable(String moisComptable) {
            this.moisComptable = moisComptable;
        }
    }

    public static void enregistrerMaterielsClient(
            Long clientId,
            Long prestataireId,
            String prestataireNom,
            List<ClientController.MaterielPrisItem> items,
            BigDecimal detteFallback) {
        if (prestataireId == null) {
            return;
        }
        String mois = YearMonth.now().toString();
        LocalDateTime now = LocalDateTime.now();

        if (items != null && !items.isEmpty()) {
            for (ClientController.MaterielPrisItem item : items) {
                if (item == null || item.getPrixUnitaire() == null) {
                    continue;
                }
                int qte = (item.getQuantite() != null && item.getQuantite() > 0) ? item.getQuantite() : 1;
                BigDecimal pu = item.getPrixUnitaire().max(BigDecimal.ZERO);
                BigDecimal total = pu.multiply(BigDecimal.valueOf(qte));
                if (total.compareTo(BigDecimal.ZERO) > 0) {
                    String desig = (item.getDesignation() != null && !item.getDesignation().isBlank())
                            ? item.getDesignation().trim()
                            : "Matériel installation";
                    MATERIEL_STORE.add(new MaterielPrisRecord(
                            SEQUENCE.getAndIncrement(),
                            clientId,
                            prestataireId,
                            prestataireNom,
                            mois,
                            desig,
                            qte,
                            pu,
                            total,
                            false,
                            now));
                }
            }
            return;
        }

        if (detteFallback != null && detteFallback.compareTo(BigDecimal.ZERO) > 0) {
            MATERIEL_STORE.add(new MaterielPrisRecord(
                    SEQUENCE.getAndIncrement(),
                    clientId,
                    prestataireId,
                    prestataireNom,
                    mois,
                    "Matériel pris (installation)",
                    1,
                    detteFallback,
                    detteFallback,
                    false,
                    now));
        }
    }

    @GetMapping("/materiels")
    @PreAuthorize("hasRole('ADMIN') or hasRole('SUPER_ADMIN')")
    public ResponseEntity<?> getMateriels(
            @RequestParam(name = "mois", required = false) String mois,
            @RequestParam(name = "prestataireId", required = false) Long prestataireId) {
        String moisFiltre = normaliserMoisOptionnel(mois);
        if (mois != null && !mois.isBlank() && moisFiltre == null) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "Format de mois invalide (attendu : YYYY-MM)."));
        }

        List<MaterielPrisRecord> resultat = new ArrayList<>();
        for (MaterielPrisRecord r : MATERIEL_STORE) {
            if (prestataireId != null && !prestataireId.equals(r.prestataireId())) {
                continue;
            }
            if (moisFiltre != null && r.moisComptable() != null && !moisFiltre.equals(r.moisComptable())) {
                continue;
            }
            resultat.add(r);
        }
        resultat.sort(Comparator.comparing(MaterielPrisRecord::datePrise).reversed());
        return ResponseEntity.ok(resultat);
    }

    @PostMapping("/materiels")
    @PreAuthorize("hasRole('ADMIN') or hasRole('SUPER_ADMIN')")
    @Transactional
    public ResponseEntity<?> ajouterMateriel(@RequestBody CreateMaterielRequest req) {
        if (req == null || req.getPrestataireId() == null || req.getPrixUnitaireFcfa() == null
                || req.getPrixUnitaireFcfa().compareTo(BigDecimal.ZERO) <= 0) {
            return ResponseEntity.badRequest().body(Map.of("message", "Prestataire ou prix invalide."));
        }
        int qte = (req.getQuantite() != null && req.getQuantite() > 0) ? req.getQuantite() : 1;
        BigDecimal pu = req.getPrixUnitaireFcfa();
        BigDecimal total = pu.multiply(BigDecimal.valueOf(qte));
        String mois = normaliserMoisOptionnel(req.getMoisComptable());
        if (mois == null) {
            mois = YearMonth.now().toString();
        }
        String nomPr = prestataireRepository.findById(req.getPrestataireId())
                .map(this::extractNomPrestataire)
                .orElse("Prestataire #" + req.getPrestataireId());
        String desig = (req.getDesignation() != null && !req.getDesignation().isBlank())
                ? req.getDesignation().trim()
                : "Matériel";

        MaterielPrisRecord created = new MaterielPrisRecord(
                SEQUENCE.getAndIncrement(),
                req.getClientId(),
                req.getPrestataireId(),
                nomPr,
                mois,
                desig,
                qte,
                pu,
                total,
                false,
                LocalDateTime.now());
        MATERIEL_STORE.add(created);

        prestataireRepository.findById(req.getPrestataireId()).ifPresent(pr -> {
            BigDecimal detteActuelle = extractDette(pr);
            BigDecimal nouvelleDette = detteActuelle.add(total);
            setDette(pr, nouvelleDette);
            prestataireRepository.save(pr);
        });

        return ResponseEntity.ok(created);
    }

    @DeleteMapping("/materiels/{id}")
    @PreAuthorize("hasRole('ADMIN') or hasRole('SUPER_ADMIN')")
    @Transactional
    public ResponseEntity<?> supprimerMateriel(@PathVariable Long id) {
        MaterielPrisRecord cible = null;
        for (MaterielPrisRecord r : MATERIEL_STORE) {
            if (id != null && id.equals(r.id())) {
                cible = r;
                break;
            }
        }
        if (cible == null) {
            return ResponseEntity.notFound().build();
        }

        MATERIEL_STORE.remove(cible);

        if (!cible.rembourse() && cible.prestataireId() != null && cible.totalFcfa() != null) {
            BigDecimal montantARetirer = cible.totalFcfa().max(BigDecimal.ZERO);
            prestataireRepository.findById(cible.prestataireId()).ifPresent(pr -> {
                BigDecimal detteActuelle = extractDette(pr);
                BigDecimal nouvelleDette = detteActuelle.subtract(montantARetirer).max(BigDecimal.ZERO);
                setDette(pr, nouvelleDette);
                prestataireRepository.save(pr);
            });
        }

        return ResponseEntity.ok(Map.of("deleted", true, "id", id));
    }

    @PostMapping("/prestataires/{prestataireId}/rembourser-dette")
    @PreAuthorize("hasRole('ADMIN') or hasRole('SUPER_ADMIN')")
    @Transactional
    public ResponseEntity<?> rembourserDette(
            @PathVariable Long prestataireId,
            @RequestBody(required = false) RemboursementMaterielRequest req) {
        return prestataireRepository.findById(prestataireId)
                .map(pr -> {
                    BigDecimal detteAvant = extractDette(pr);
                    BigDecimal versement = (req != null && req.getMontantVerse() != null)
                            ? req.getMontantVerse().max(BigDecimal.ZERO)
                            : detteAvant;
                    BigDecimal detteApres = detteAvant.subtract(versement).max(BigDecimal.ZERO);

                    setDette(pr, detteApres);
                    prestataireRepository.save(pr);

                    if (detteApres.compareTo(BigDecimal.ZERO) == 0) {
                        for (int i = 0; i < MATERIEL_STORE.size(); i++) {
                            MaterielPrisRecord cur = MATERIEL_STORE.get(i);
                            if (prestataireId.equals(cur.prestataireId()) && !cur.rembourse()) {
                                MATERIEL_STORE.set(i, new MaterielPrisRecord(
                                        cur.id(), cur.clientId(), cur.prestataireId(), cur.prestataireNom(),
                                        cur.moisComptable(), cur.designation(), cur.quantite(),
                                        cur.prixUnitaireFcfa(), cur.totalFcfa(), true, cur.datePrise()));
                            }
                        }
                    }

                    Map<String, Object> body = new LinkedHashMap<>();
                    body.put("prestataireId", prestataireId);
                    body.put("detteAvant", detteAvant);
                    body.put("montantVerse", versement);
                    body.put("detteApres", detteApres);
                    return ResponseEntity.ok(body);
                })
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    private String normaliserMoisOptionnel(String mois) {
        if (mois == null || mois.isBlank()) {
            return null;
        }
        try {
            return YearMonth.parse(mois.trim()).toString();
        } catch (DateTimeParseException ex) {
            return null;
        }
    }

    private String extractNomPrestataire(Object pr) {
        for (String g : List.of("getNom", "getNomComplet", "getLibelle")) {
            try {
                Object val = pr.getClass().getMethod(g).invoke(pr);
                if (val != null && !val.toString().isBlank()) {
                    return val.toString().trim();
                }
            } catch (Exception ignored) {
            }
        }
        return "Prestataire";
    }

    private BigDecimal extractDette(Object pr) {
        for (String g : List.of("getDetteMaterielle", "getDetteMaterielleFcfa", "getDette", "getSoldeDette")) {
            try {
                Object val = pr.getClass().getMethod(g).invoke(pr);
                if (val instanceof BigDecimal bd) {
                    return bd;
                }
                if (val instanceof Number n) {
                    return BigDecimal.valueOf(n.doubleValue());
                }
            } catch (Exception ignored) {
            }
        }
        return BigDecimal.ZERO;
    }

    private void setDette(Object pr, BigDecimal valeur) {
        for (String s : List.of("setDetteMaterielle", "setDetteMaterielleFcfa", "setDette", "setSoldeDette")) {
            try {
                Method m = pr.getClass().getMethod(s, BigDecimal.class);
                m.invoke(pr, valeur);
            } catch (Exception ignored) {
            }
        }
    }
}