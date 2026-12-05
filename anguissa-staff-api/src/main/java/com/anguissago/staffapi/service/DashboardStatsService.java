package com.anguissago.staffapi.service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.List;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import com.anguissago.staffapi.dto.DashboardStatsResponseDto;
import com.anguissago.staffapi.models.MouvementFinanceMensuelEntity;
import com.anguissago.staffapi.repository.MouvementFinanceMensuelRepository;

@Service
public class DashboardStatsService {

    private static final ZoneId ZONE_METIER = ZoneId.of("Africa/Douala");

    private final MikroTikService mikroTikService;
    private final MouvementFinanceMensuelRepository mouvementRepository;

    @Value("${dashboard.starlink.bandwidth:185 Mbps}")
    private String starlinkBandwidth;

    @Value("${dashboard.starlink.status:Stable}")
    private String starlinkStatus;

    public DashboardStatsService(
            MikroTikService mikroTikService,
            MouvementFinanceMensuelRepository mouvementRepository) {
        this.mikroTikService = mikroTikService;
        this.mouvementRepository = mouvementRepository;
    }

    public DashboardStatsResponseDto getStats() {
        LocalDate aujourdHui = LocalDate.now(ZONE_METIER);
        LocalDate hier = aujourdHui.minusDays(1);

        long abonnesActifs = compterAbonnesHotspot();
        long sessionsHotspot = compterSessionsActives();
        long revenusDuJour = calculerRevenusJour(aujourdHui);
        long revenusHier = calculerRevenusJour(hier);

        String evolutionRevenus = formaterEvolution(revenusDuJour, revenusHier, "/ hier");
        boolean revenusPositif = !evolutionRevenus.startsWith("-");

        String bandwidth = (starlinkBandwidth != null && !starlinkBandwidth.isBlank())
                ? starlinkBandwidth.trim()
                : "185 Mbps";
        String status = (starlinkStatus != null && !starlinkStatus.isBlank())
                ? starlinkStatus.trim()
                : "Stable";

        return new DashboardStatsResponseDto(
                abonnesActifs,
                "+12% ce mois",
                true,
                sessionsHotspot,
                "+5% aujourd'hui",
                true,
                bandwidth,
                status,
                true,
                revenusDuJour,
                evolutionRevenus,
                revenusPositif
        );
    }

    private long compterAbonnesHotspot() {
        try {
            List<MikroTikService.MikrotikHotspotUser> users = mikroTikService.getAllHotspotUsers();
            if (users == null) {
                return 0L;
            }
            return users.stream().filter(u -> !u.disabled()).count();
        } catch (Exception e) {
            System.err.println("DashboardStatsService : impossible de compter les utilisateurs Hotspot : " + e.getMessage());
            return 0L;
        }
    }

    private long compterSessionsActives() {
        try {
            List<?> active = mikroTikService.getActiveHotspotUsers();
            return active != null ? active.size() : 0L;
        } catch (Exception e) {
            System.err.println("DashboardStatsService : impossible de compter les sessions actives : " + e.getMessage());
            return 0L;
        }
    }

    @SuppressWarnings("null")
    private long calculerRevenusJour(LocalDate jour) {
        try {
            String mois = YearMonth.from(jour).toString();
            List<MouvementFinanceMensuelEntity> mouvements =
                    mouvementRepository.findByMoisComptableOrderByDateOperationDesc(mois);
            if (mouvements == null || mouvements.isEmpty()) {
                return 0L;
            }

            LocalDateTime debut = jour.atStartOfDay();
            LocalDateTime fin = jour.atTime(LocalTime.MAX);

            BigDecimal somme = mouvements.stream()
                    .filter(m -> m.getDateOperation() != null
                            && !m.getDateOperation().isBefore(debut)
                            && !m.getDateOperation().isAfter(fin))
                    .map(m -> m.getMontantBrutFcfa() != null ? m.getMontantBrutFcfa() : BigDecimal.ZERO)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);

            return somme.longValue();
        } catch (Exception e) {
            System.err.println("DashboardStatsService : impossible de calculer les revenus pour " + jour + " : " + e.getMessage());
            return 0L;
        }
    }

    private String formaterEvolution(long actuel, long precedent, String suffixe) {
        if (precedent <= 0L) {
            return actuel > 0L ? "+100% " + suffixe : "0% " + suffixe;
        }
        long pct = Math.round(((double) (actuel - precedent) / precedent) * 100.0);
        return (pct >= 0 ? "+" : "") + pct + "% " + suffixe;
    }
}