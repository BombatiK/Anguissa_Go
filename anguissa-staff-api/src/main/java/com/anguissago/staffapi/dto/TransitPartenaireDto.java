package com.anguissago.staffapi.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public class TransitPartenaireDto {
    private Long id;
    private String moisComptable;
    private Long prestataireId;
    private String prestataireNom;
    private String typeMouvement;
    private BigDecimal montant;
    private BigDecimal montantAvant;
    private BigDecimal montantApres;
    private String motif;
    private String auteur;
    private LocalDateTime dateOperation;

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
