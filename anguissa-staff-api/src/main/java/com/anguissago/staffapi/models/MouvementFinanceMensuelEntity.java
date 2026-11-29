package com.anguissago.staffapi.models;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.SequenceGenerator;
import jakarta.persistence.Table;

@Entity
@Table(name = "MOUVEMENTS_FINANCE_MENSUEL")
public class MouvementFinanceMensuelEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.SEQUENCE, generator = "mvt_fin_seq")
    @SequenceGenerator(name = "mvt_fin_seq", sequenceName = "MOUVEMENTS_FINANCE_MENSUEL_SEQ", allocationSize = 1)
    private Long id;

    @Column(name = "MOIS_COMPTABLE", nullable = false, length = 7)
    private String moisComptable; // ex: "2026-11"

    @Column(name = "CLIENT_ID", nullable = false)
    private Long clientId;

    @Column(name = "CLIENT_NOM", nullable = false, length = 160)
    private String clientNom;

    @Column(name = "ABONNEMENT_ID")
    private Long abonnementId;

    @Column(name = "PROFIL_OFFRE", nullable = false, length = 60)
    private String profilOffre;

    @Column(name = "SOURCE_TYPE", nullable = false, length = 20)
    private String sourceType; // PROMOTEUR ou PRESTATAIRE

    @Column(name = "PRESTATAIRE_ID")
    private Long prestataireId;

    @Column(name = "PRESTATAIRE_NOM", length = 120)
    private String prestataireNom;

    @Column(name = "TAUX_COMMISSION", nullable = false, precision = 5, scale = 2)
    private BigDecimal tauxCommission;

    @Column(name = "MONTANT_BRUT_FCFA", nullable = false, precision = 12, scale = 2)
    private BigDecimal montantBrutFcfa;

    @Column(name = "PART_PRESTATAIRE_FCFA", nullable = false, precision = 12, scale = 2)
    private BigDecimal partPrestataireFcfa;

    @Column(name = "PART_PROMOTEUR_FCFA", nullable = false, precision = 12, scale = 2)
    private BigDecimal partPromoteurFcfa;

    @Column(name = "DATE_OPERATION", nullable = false)
    private LocalDateTime dateOperation;

    @PrePersist
    protected void onCreate() {
        if (this.dateOperation == null) {
            this.dateOperation = LocalDateTime.now();
        }
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getMoisComptable() {
        return moisComptable;
    }

    public void setMoisComptable(String moisComptable) {
        this.moisComptable = moisComptable;
    }

    public Long getClientId() {
        return clientId;
    }

    public void setClientId(Long clientId) {
        this.clientId = clientId;
    }

    public String getClientNom() {
        return clientNom;
    }

    public void setClientNom(String clientNom) {
        this.clientNom = clientNom;
    }

    public Long getAbonnementId() {
        return abonnementId;
    }

    public void setAbonnementId(Long abonnementId) {
        this.abonnementId = abonnementId;
    }

    public String getProfilOffre() {
        return profilOffre;
    }

    public void setProfilOffre(String profilOffre) {
        this.profilOffre = profilOffre;
    }

    public String getSourceType() {
        return sourceType;
    }

    public void setSourceType(String sourceType) {
        this.sourceType = sourceType;
    }

    public Long getPrestataireId() {
        return prestataireId;
    }

    public void setPrestataireId(Long prestataireId) {
        this.prestataireId = prestataireId;
    }

    public String getPrestataireNom() {
        return prestataireNom;
    }

    public void setPrestataireNom(String prestataireNom) {
        this.prestataireNom = prestataireNom;
    }

    public BigDecimal getTauxCommission() {
        return tauxCommission;
    }

    public void setTauxCommission(BigDecimal tauxCommission) {
        this.tauxCommission = tauxCommission;
    }

    public BigDecimal getMontantBrutFcfa() {
        return montantBrutFcfa;
    }

    public void setMontantBrutFcfa(BigDecimal montantBrutFcfa) {
        this.montantBrutFcfa = montantBrutFcfa;
    }

    public BigDecimal getPartPrestataireFcfa() {
        return partPrestataireFcfa;
    }

    public void setPartPrestataireFcfa(BigDecimal partPrestataireFcfa) {
        this.partPrestataireFcfa = partPrestataireFcfa;
    }

    public BigDecimal getPartPromoteurFcfa() {
        return partPromoteurFcfa;
    }

    public void setPartPromoteurFcfa(BigDecimal partPromoteurFcfa) {
        this.partPromoteurFcfa = partPromoteurFcfa;
    }

    public LocalDateTime getDateOperation() {
        return dateOperation;
    }

    public void setDateOperation(LocalDateTime dateOperation) {
        this.dateOperation = dateOperation;
    }
}