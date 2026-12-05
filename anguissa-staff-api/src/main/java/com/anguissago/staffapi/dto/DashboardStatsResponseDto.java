package com.anguissago.staffapi.dto;

public record DashboardStatsResponseDto(
        long abonnesActifs,
        String abonnesActifsEvolution,
        boolean abonnesActifsPositif,

        long sessionsHotspot,
        String sessionsHotspotEvolution,
        boolean sessionsHotspotPositif,

        String bandePassanteStarlink,
        String bandePassanteEvolution,
        boolean bandePassantePositif,

        long revenusDuJour,
        String revenusDuJourEvolution,
        boolean revenusDuJourPositif) {
}