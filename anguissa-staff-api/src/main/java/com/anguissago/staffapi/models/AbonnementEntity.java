package com.anguissago.staffapi.models;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import com.fasterxml.jackson.annotation.JsonBackReference;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.SequenceGenerator;
import jakarta.persistence.Table;

@Entity
@Table(name = "ABONNEMENTS")
public class AbonnementEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.SEQUENCE, generator = "abonnement_seq")
    @SequenceGenerator(name = "abonnement_seq", sequenceName = "ABONNEMENTS_SEQ", allocationSize = 1)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "CLIENT_ID", nullable = false)
    @JsonBackReference
    private ClientEntity client;

    @Column(name = "PROFIL_OFFRE", nullable = false, length = 60)
    private String profilOffre;

    @Column(name = "ACTIVATION")
    private LocalDateTime activation;

    @Column(name = "EXPIRATION")
    private LocalDateTime expiration;

    @Column(name = "PUISSANCE_SIGNAL", precision = 8, scale = 2)
    private BigDecimal puissanceSignal;

    @Column(name = "COMMENTAIRE", length = 180)
    private String commentaire;

    @Column(name = "MONTANT_PACKAGE", precision = 12, scale = 2)
    private BigDecimal montantPackage;

    @Column(name = "PART_PRESTATAIRE", precision = 12, scale = 2)
    private BigDecimal partPrestataire;

    @Column(name = "PART_PROMOTEUR", precision = 12, scale = 2)
    private BigDecimal partPromoteur;

    @Column(name = "DATE_CREATION", updatable = false)
    private LocalDateTime dateCreation;

    @Column(name = "DATE_MISE_A_JOUR")
    private LocalDateTime dateMiseAJour;

    @PrePersist
    protected void onCreate() {
        LocalDateTime now = LocalDateTime.now();
        if (this.dateCreation == null) {
            this.dateCreation = now;
        }
        this.dateMiseAJour = now;
        if (this.profilOffre == null || this.profilOffre.isBlank()) {
            this.profilOffre = "Starter";
        }
    }

    @PreUpdate
    protected void onUpdate() {
        this.dateMiseAJour = LocalDateTime.now();
        if (this.profilOffre == null || this.profilOffre.isBlank()) {
            this.profilOffre = "Starter";
        }
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public ClientEntity getClient() {
        return client;
    }

    public void setClient(ClientEntity client) {
        this.client = client;
    }

    public String getProfilOffre() {
        return profilOffre;
    }

    public void setProfilOffre(String profilOffre) {
        this.profilOffre = profilOffre;
    }

    public LocalDateTime getActivation() {
        return activation;
    }

    public void setActivation(LocalDateTime activation) {
        this.activation = activation;
    }

    public LocalDateTime getExpiration() {
        return expiration;
    }

    public void setExpiration(LocalDateTime expiration) {
        this.expiration = expiration;
    }

    public BigDecimal getPuissanceSignal() {
        return puissanceSignal;
    }

    public void setPuissanceSignal(BigDecimal puissanceSignal) {
        this.puissanceSignal = puissanceSignal;
    }

    public String getCommentaire() {
        return commentaire;
    }

    public void setCommentaire(String commentaire) {
        this.commentaire = commentaire;
    }

    public BigDecimal getMontantPackage() {
        return montantPackage;
    }

    public void setMontantPackage(BigDecimal montantPackage) {
        this.montantPackage = montantPackage;
    }

    public BigDecimal getPartPrestataire() {
        return partPrestataire;
    }

    public void setPartPrestataire(BigDecimal partPrestataire) {
        this.partPrestataire = partPrestataire;
    }

    public BigDecimal getPartPromoteur() {
        return partPromoteur;
    }

    public void setPartPromoteur(BigDecimal partPromoteur) {
        this.partPromoteur = partPromoteur;
    }

    public LocalDateTime getDateCreation() {
        return dateCreation;
    }

    public void setDateCreation(LocalDateTime dateCreation) {
        this.dateCreation = dateCreation;
    }

    public LocalDateTime getDateMiseAJour() {
        return dateMiseAJour;
    }

    public void setDateMiseAJour(LocalDateTime dateMiseAJour) {
        this.dateMiseAJour = dateMiseAJour;
    }
}