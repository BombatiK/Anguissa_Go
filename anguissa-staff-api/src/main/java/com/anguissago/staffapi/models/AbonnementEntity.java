package com.anguissago.staffapi.models;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import org.hibernate.annotations.CreationTimestamp;

import com.fasterxml.jackson.annotation.JsonBackReference;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

@Entity
@Table(name = "ABONNEMENT")
public class AbonnementEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "ID", columnDefinition = "NUMBER")
    private Long id;

    @CreationTimestamp
    @Column(name = "DATE_CREATION", nullable = false, updatable = false, columnDefinition = "TIMESTAMP")
    private LocalDateTime dateCreation;

    @Column(name = "PROFIL_OFFRE", length = 60, columnDefinition = "VARCHAR2(60)")
    private String profilOffre;

    @Column(name = "ACTIVATION", columnDefinition = "TIMESTAMP")
    private LocalDateTime activation;

    @Column(name = "EXPIRATION", columnDefinition = "TIMESTAMP")
    private LocalDateTime expiration;

    @Column(name = "COMMENTAIRE", length = 180, columnDefinition = "VARCHAR2(180)")
    private String commentaire;

    @Column(name = "PUISSANCE_SIGNAL", precision = 6, scale = 2, columnDefinition = "NUMBER(6,2)")
    private BigDecimal puissanceSignal;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "CLIENT_ID", nullable = false)
    @JsonBackReference
    private ClientEntity client;

    public AbonnementEntity() {
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public LocalDateTime getDateCreation() {
        return dateCreation;
    }

    public void setDateCreation(LocalDateTime dateCreation) {
        this.dateCreation = dateCreation;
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

    public String getCommentaire() {
        return commentaire;
    }

    public void setCommentaire(String commentaire) {
        this.commentaire = commentaire;
    }

    public BigDecimal getPuissanceSignal() {
        return puissanceSignal;
    }

    public void setPuissanceSignal(BigDecimal puissanceSignal) {
        this.puissanceSignal = puissanceSignal;
    }

    public ClientEntity getClient() {
        return client;
    }

    public void setClient(ClientEntity client) {
        this.client = client;
    }

    /**
     * @return String return the profilOffre
     */
    public String getProfilOffre() {
        return profilOffre;
    }

    /**
     * @param profilOffre the profilOffre to set
     */
    public void setProfilOffre(String profilOffre) {
        this.profilOffre = profilOffre;
    }

}