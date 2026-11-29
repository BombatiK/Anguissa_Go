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
@Table(name = "TRANSITS_PARTENAIRES")
public class TransitPartenaireEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.SEQUENCE, generator = "transits_partenaires_seq_gen")
    @SequenceGenerator(name = "transits_partenaires_seq_gen", sequenceName = "TRANSITS_PARTENAIRES_SEQ", allocationSize = 1)
    @Column(name = "ID", nullable = false)
    private Long id;

    @Column(name = "MOIS_COMPTABLE", length = 7, nullable = false)
    private String moisComptable;

    @Column(name = "PRESTATAIRE_ID", nullable = false)
    private Long prestataireId;

    @Column(name = "PRESTATAIRE_NOM", length = 120, nullable = false)
    private String prestataireNom;

    @Column(name = "TYPE_MOUVEMENT", length = 40, nullable = false)
    private String typeMouvement;

    @Column(name = "MONTANT", precision = 15, scale = 2, nullable = false)
    private BigDecimal montant;

    @Column(name = "MONTANT_AVANT", precision = 15, scale = 2)
    private BigDecimal montantAvant;

    @Column(name = "MONTANT_APRES", precision = 15, scale = 2)
    private BigDecimal montantApres;

    @Column(name = "MOTIF", length = 255, nullable = false)
    private String motif;

    @Column(name = "AUTEUR", length = 100)
    private String auteur;

    @Column(name = "DATE_OPERATION", nullable = false)
    private LocalDateTime dateOperation;

    @PrePersist
    public void prePersist() {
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

    public String getTypeMouvement() {
        return typeMouvement;
    }

    public void setTypeMouvement(String typeMouvement) {
        this.typeMouvement = typeMouvement;
    }

    public BigDecimal getMontant() {
        return montant;
    }

    public void setMontant(BigDecimal montant) {
        this.montant = montant;
    }

    public BigDecimal getMontantAvant() {
        return montantAvant;
    }

    public void setMontantAvant(BigDecimal montantAvant) {
        this.montantAvant = montantAvant;
    }

    public BigDecimal getMontantApres() {
        return montantApres;
    }

    public void setMontantApres(BigDecimal montantApres) {
        this.montantApres = montantApres;
    }

    public String getMotif() {
        return motif;
    }

    public void setMotif(String motif) {
        this.motif = motif;
    }

    public String getAuteur() {
        return auteur;
    }

    public void setAuteur(String auteur) {
        this.auteur = auteur;
    }

    public LocalDateTime getDateOperation() {
        return dateOperation;
    }

    public void setDateOperation(LocalDateTime dateOperation) {
        this.dateOperation = dateOperation;
    }
}