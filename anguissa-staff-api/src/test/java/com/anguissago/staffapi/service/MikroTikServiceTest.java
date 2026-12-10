package com.anguissago.staffapi.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import org.junit.jupiter.api.Test;

class MikroTikServiceTest {

    private final MikroTikService service = new MikroTikService();

    @Test
    void acceptsAnExplicitEmptyUserList() throws Exception {
        assertEquals(0, service.parseHotspotUsersBody("[]").size());
    }

    @Test
    void rejectsBlankResponseInsteadOfTreatingItAsAnEmptyUserList() {
        assertThrows(IllegalArgumentException.class, () -> service.parseHotspotUsersBody(" "));
    }

    @Test
    void rejectsObjectsWithoutAUserIdentifier() {
        assertThrows(IllegalArgumentException.class, () -> service.parseHotspotUsersBody("{}"));
    }
}
