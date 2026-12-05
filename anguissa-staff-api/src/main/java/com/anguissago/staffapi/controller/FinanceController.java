package com.anguissago.staffapi.controller;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.Comparator;
import java.util.List;
import java.util.Map;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.anguissago.staffapi.dto.PrestataireDto;
import com.anguissago.staffapi.dto.TarifDto;
import com.anguissago.staffapi.dto.TransitPartenaireDto;
import com.anguissago.staffapi.models.PackageTarifEntity;
import com.anguissago.staffapi.models.PrestataireEntity;
import com.anguissago.staffapi.models.TransitPartenaireEntity;
import com.anguissago.staffapi.repository.PackageTarifRepository;
import com.anguissago.staffapi.repository.PrestataireRepository;
import com.anguissago.staffapi.repository.TransitPartenaireRepository;
import com.anguissago.staffapi.service.FinanceComptabiliteService;

@RestController
@RequestMapping("/api/finance")
@CrossOrigin(origins = "*", maxAge = 3600)
public class FinanceController {

    private final FinanceComptabiliteService financeComptabiliteService;
    private final PackageTarifRepository packageTarifRepository;
    private final PrestataireRepository prestataireRepository;
    private final TransitPartenaireRepository transitPartenaireRepository;

    public FinanceController(
            FinanceComptabiliteService financeComptabiliteService,
            PackageTarifRepository packageTarifRepository,
            PrestataireRepository prestataireRepository,
            TransitPartenaireRepository transitPartenaireRepository) {
        this.financeComptabiliteService = financeComptabiliteService;
        this.packageTarifRepository = packageTarifRepository;
        this.prestataireRepository = prestataireRepository;
        this.transitPartenaireRepository = transitPartenaireRepository;
    }

    @GetMapping("/mensuel")
    @PreAuthorize("hasRole('ADMIN') or hasRole('SUPER_ADMIN')")
    @Transactional(readOnly = true)
    public ResponseEntity<?> getResumeMensuel(
            @RequestParam(required = false) String mois) {
        String moisCible = normaliserMois(mois);
        if (moisCible == null) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "Format de mois invalide (attendu : YYYY-MM)."));
        }
        return ResponseEntity.ok(financeComptabiliteService.construireResumeMensuel(moisCible));
    }

    @GetMapping("/mouvements")
    @PreAuthorize("hasRole('ADMIN') or hasRole('SUPER_ADMIN')")
    @Transactional(readOnly = true)
    public ResponseEntity<?> getMouvements(
            @RequestParam(required = false) String mois,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "200") int size) {
        return getMouvementsMensuels(mois, page, size);
    }

    @GetMapping("/mensuel/mouvements")
    @PreAuthorize("hasRole('ADMIN') or hasRole('SUPER_ADMIN')")
    @Transactional(readOnly = true)
    public ResponseEntity<?> getMouvementsMensuels(
            @RequestParam(required = false) String mois,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "100") int size) {
        String moisCible = normaliserMois(mois);
        if (moisCible == null) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "Format de mois invalide (attendu : YYYY-MM)."));
        }
        if (page < 0 || size < 1 || size > 500) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "La page doit être supérieure ou égale à 0 et la taille comprise entre 1 et 500."));
        }

        Page<?> mouvements = financeComptabiliteService.getMouvementsMensuels(
                moisCible,
                PageRequest.of(
                        page,
                        size,
                        Sort.by(Sort.Order.desc("dateOperation"), Sort.Order.desc("id"))));
        return ResponseEntity.ok(Map.of(
                "content", mouvements.getContent(),
                "page", mouvements.getNumber(),
                "size", mouvements.getSize(),
                "totalElements", mouvements.getTotalElements(),
                "totalPages", mouvements.getTotalPages()));
    }

    @GetMapping("/tarifs")
    @PreAuthorize("hasRole('ADMIN') or hasRole('SUPER_ADMIN')")
    @Transactional(readOnly = true)
    public ResponseEntity<List<TarifDto>> getTarifs() {
        List<TarifDto> tarifs = packageTarifRepository.findAll()
                .stream()
                .sorted(Comparator.comparing(t -> t.getProfilOffre() != null ? t.getProfilOffre() : ""))
                .map(this::toTarifDto)
                .toList();
        return ResponseEntity.ok(tarifs);
    }

    @PutMapping("/tarifs")
    @PreAuthorize("hasRole('ADMIN') or hasRole('SUPER_ADMIN')")
    @Transactional
    public ResponseEntity<?> sauvegarderTarif(@RequestBody TarifDto tarif) {
        if (tarif == null || tarif.getProfilOffre() == null || tarif.getProfilOffre().isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("message", "Profil d'offre obligatoire."));
        }
        PackageTarifEntity saved = financeComptabiliteService.mettreAJourTarifPackage(
                tarif.getProfilOffre(),
                toBigDecimal(tarif.getMontantFcfa()));
        return ResponseEntity.ok(toTarifDto(saved));
    }

    @GetMapping("/prestataires")
    @PreAuthorize("hasRole('ADMIN') or hasRole('SUPER_ADMIN')")
    @Transactional(readOnly = true)
    public ResponseEntity<List<PrestataireDto>> getPrestataires() {
        List<PrestataireDto> liste = prestataireRepository.findAll()
                .stream()
                .sorted(Comparator.comparing(p -> p.getNom() != null ? p.getNom().toLowerCase() : ""))
                .map(this::toPrestataireDto)
                .toList();
        return ResponseEntity.ok(liste);
    }

    @PostMapping("/prestataires")
    @PreAuthorize("hasRole('ADMIN') or hasRole('SUPER_ADMIN')")
    @Transactional
    public ResponseEntity<?> creerPrestataire(@RequestBody PrestataireDto dto) {
        if (dto == null || dto.getNom() == null || dto.getNom().isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("message", "Le nom du prestataire est obligatoire."));
        }

        PrestataireEntity entity = new PrestataireEntity();
        entity.setNom(dto.getNom().trim());
        entity.setTelephone(dto.getTelephone() != null ? dto.getTelephone().trim() : null);
        entity.setPourcentageCommission(toBigDecimal(dto.getPourcentageCommission()));
        entity.setActif(dto.getActif() != null ? dto.getActif() : Boolean.TRUE);

        PrestataireEntity saved = prestataireRepository.save(entity);
        return ResponseEntity.status(HttpStatus.CREATED).body(toPrestataireDto(saved));
    }

    @PutMapping("/prestataires/{id}")
    @PreAuthorize("hasRole('ADMIN') or hasRole('SUPER_ADMIN')")
    @Transactional
    public ResponseEntity<?> mettreAJourPrestataire(
            @PathVariable Long id,
            @RequestBody PrestataireDto dto) {
        return prestataireRepository.findById(id)
                .map(existing -> {
                    if (dto.getNom() != null && !dto.getNom().isBlank()) {
                        existing.setNom(dto.getNom().trim());
                    }
                    if (dto.getTelephone() != null) {
                        existing.setTelephone(dto.getTelephone().trim());
                    }
                    if (dto.getPourcentageCommission() != null) {
                        existing.setPourcentageCommission(toBigDecimal(dto.getPourcentageCommission()));
                    }
                    if (dto.getActif() != null) {
                        existing.setActif(dto.getActif());
                    }
                    return ResponseEntity.ok(toPrestataireDto(prestataireRepository.save(existing)));
                })
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @GetMapping("/transits")
    @PreAuthorize("hasRole('ADMIN') or hasRole('SUPER_ADMIN')")
    @Transactional(readOnly = true)
    public ResponseEntity<?> getHistoriqueTransits(
            @RequestParam(required = false) String mois,
            @RequestParam(required = false) Long prestataireId) {
        String moisCible = normaliserMois(mois);
        if (moisCible == null) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "Format de mois invalide (attendu : YYYY-MM)."));
        }

        List<TransitPartenaireEntity> entities = (prestataireId != null)
                ? transitPartenaireRepository.findByMoisComptableAndPrestataireIdOrderByDateOperationDescIdDesc(
                        moisCible,
                        prestataireId)
                : transitPartenaireRepository.findByMoisComptableOrderByDateOperationDescIdDesc(moisCible);

        return ResponseEntity.ok(entities.stream().map(this::toTransitDto).toList());
    }

    @PostMapping("/transits")
    @PreAuthorize("hasRole('ADMIN') or hasRole('SUPER_ADMIN')")
    @Transactional
    public ResponseEntity<?> enregistrerTransit(@RequestBody TransitPartenaireDto request) {
        if (request == null || request.getPrestataireId() == null) {
            return ResponseEntity.badRequest().body(Map.of("message", "Prestataire obligatoire."));
        }
        BigDecimal montant = toBigDecimal(request.getMontant());
        if (montant.compareTo(BigDecimal.ZERO) == 0) {
            return ResponseEntity.badRequest().body(Map.of("message", "Montant du transit obligatoire."));
        }
        if (request.getMotif() == null || request.getMotif().isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("message", "Motif obligatoire pour la traçabilité."));
        }

        String mois = normaliserMois(request.getMoisComptable());
        if (mois == null) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "Format de mois invalide (attendu : YYYY-MM)."));
        }

        String typeMouvement = (request.getTypeMouvement() != null && !request.getTypeMouvement().isBlank())
                ? request.getTypeMouvement().trim()
                : "VERSEMENT_ANTICIPE";

        String nomPrestataire = request.getPrestataireNom();
        if (nomPrestataire == null || nomPrestataire.isBlank()) {
            nomPrestataire = prestataireRepository.findById(request.getPrestataireId())
                    .map(PrestataireEntity::getNom)
                    .filter(n -> n != null && !n.isBlank())
                    .orElse("Prestataire #" + request.getPrestataireId());
        }

        TransitPartenaireEntity entity = new TransitPartenaireEntity();
        entity.setMoisComptable(mois);
        entity.setPrestataireId(request.getPrestataireId());
        entity.setPrestataireNom(nomPrestataire.trim());
        entity.setTypeMouvement(typeMouvement);
        entity.setMontant(montant);
        entity.setMontantAvant(request.getMontantAvant() != null ? toBigDecimal(request.getMontantAvant()) : null);
        entity.setMontantApres(request.getMontantApres() != null ? toBigDecimal(request.getMontantApres()) : null);
        entity.setMotif(request.getMotif().trim());
        entity.setAuteur(resolveAuteurCourant(request.getAuteur()));
        entity.setDateOperation(request.getDateOperation() != null ? request.getDateOperation() : LocalDateTime.now());

        TransitPartenaireEntity saved = transitPartenaireRepository.save(entity);
        return ResponseEntity.status(HttpStatus.CREATED).body(toTransitDto(saved));
    }

    private BigDecimal toBigDecimal(Number value) {
        if (value == null) {
            return BigDecimal.ZERO;
        }
        if (value instanceof BigDecimal bd) {
            return bd;
        }
        return BigDecimal.valueOf(value.doubleValue());
    }

    private String normaliserMois(String mois) {
        if (mois == null || mois.isBlank()) {
            return YearMonth.now().toString();
        }
        String clean = mois.trim();
        try {
            return YearMonth.parse(clean).toString();
        } catch (DateTimeParseException ex) {
            return null;
        }
    }

    private TarifDto toTarifDto(PackageTarifEntity entity) {
        TarifDto dto = new TarifDto();
        dto.setId(entity.getId());
        dto.setProfilOffre(entity.getProfilOffre());
        dto.setMontantFcfa(entity.getMontantFcfa());
        return dto;
    }

    private PrestataireDto toPrestataireDto(PrestataireEntity entity) {
        PrestataireDto dto = new PrestataireDto();
        dto.setId(entity.getId());
        dto.setNom(entity.getNom());
        dto.setTelephone(entity.getTelephone());
        dto.setPourcentageCommission(entity.getPourcentageCommission());
        dto.setActif(entity.getActif());
        return dto;
    }

    private TransitPartenaireDto toTransitDto(TransitPartenaireEntity entity) {
        TransitPartenaireDto dto = new TransitPartenaireDto();
        dto.setId(entity.getId());
        dto.setMoisComptable(entity.getMoisComptable());
        dto.setPrestataireId(entity.getPrestataireId());
        dto.setPrestataireNom(entity.getPrestataireNom());
        dto.setTypeMouvement(entity.getTypeMouvement());
        dto.setMontant(entity.getMontant());
        dto.setMontantAvant(entity.getMontantAvant());
        dto.setMontantApres(entity.getMontantApres());
        dto.setMotif(entity.getMotif());
        dto.setAuteur(entity.getAuteur());
        dto.setDateOperation(entity.getDateOperation());
        return dto;
    }

    private String resolveAuteurCourant(String auteurFourni) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.isAuthenticated() && auth.getName() != null
                && !"anonymousUser".equals(auth.getName())) {
            return auth.getName();
        }
        return (auteurFourni != null && !auteurFourni.isBlank()) ? auteurFourni.trim() : "ADMIN / SUPER_ADMIN";
    }
}