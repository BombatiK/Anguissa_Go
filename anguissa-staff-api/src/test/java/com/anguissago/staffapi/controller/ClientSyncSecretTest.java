package com.anguissago.staffapi.controller;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class ClientSyncSecretTest {

    @Test
    void acceptsOnlyConfiguredMatchingSecrets() {
        assertTrue(ClientController.isValidMikrotikSyncSecret("shared-secret", "shared-secret"));
        assertFalse(ClientController.isValidMikrotikSyncSecret("shared-secret", "wrong-secret"));
        assertFalse(ClientController.isValidMikrotikSyncSecret("", "shared-secret"));
        assertFalse(ClientController.isValidMikrotikSyncSecret("shared-secret", null));
    }
}
