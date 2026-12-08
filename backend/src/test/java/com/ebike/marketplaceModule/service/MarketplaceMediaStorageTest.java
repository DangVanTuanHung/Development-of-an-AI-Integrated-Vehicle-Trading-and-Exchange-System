package com.ebike.marketplaceModule.service;

import com.ebike.config.S3StorageProperties;
import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import software.amazon.awssdk.services.s3.S3Client;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class MarketplaceMediaStorageTest {
    @TempDir Path directory;

    @Test
    void localUploadRetainsTheExistingUrlAndNeverCallsS3() throws Exception {
        var client = mock(S3Client.class);
        var storage = new MarketplaceMediaStorage(client, new S3StorageProperties(), directory.toString(), false);
        byte[] bytes = { 1, 2, 3 };
        assertEquals("/api/v1/media/marketplace/vehicle.jpg", storage.save("vehicle.jpg", bytes, "image/jpeg"));
        assertArrayEquals(bytes, Files.readAllBytes(storage.localFile("vehicle.jpg")));
        assertNull(storage.remoteUrl("vehicle.jpg"));
        verifyNoInteractions(client);
    }

    @Test
    void filenamesCannotEscapeTheMediaDirectory() {
        var storage = new MarketplaceMediaStorage(mock(S3Client.class), new S3StorageProperties(), directory.toString(), false);
        for (String invalid : new String[]{ "..", "../vehicle.jpg", "media/vehicle.jpg", "lock:vehicle.jpg" }) {
            assertThrows(IllegalArgumentException.class, () -> storage.localFile(invalid));
        }
    }
}
