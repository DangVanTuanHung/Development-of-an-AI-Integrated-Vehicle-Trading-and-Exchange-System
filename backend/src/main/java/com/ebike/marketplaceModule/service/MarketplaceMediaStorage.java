package com.ebike.marketplaceModule.service;

import com.ebike.config.S3StorageProperties;
import jakarta.annotation.PreDestroy;
import java.io.IOException;
import java.net.URI;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.time.Duration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3Configuration;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;

@Service
public class MarketplaceMediaStorage {
    private static final String OBJECT_PREFIX = "marketplace/";
    private final Path localRoot;
    private final S3Client client;
    private final String bucket;
    private final S3Presigner presigner;

    public MarketplaceMediaStorage(S3Client client, S3StorageProperties properties,
            @Value("${app.marketplace.storage.root}") String localRoot,
            @Value("${app.marketplace.storage.s3-enabled:false}") boolean s3Enabled) {
        this.localRoot = Path.of(localRoot).toAbsolutePath().normalize();
        this.client = client;
        this.bucket = s3Enabled ? properties.getBucket() : "local-marketplace";
        if (s3Enabled) {
            if (properties.getEndpoint().isBlank() || properties.getAccessKey().isBlank()
                    || properties.getSecretKey().isBlank() || bucket.isBlank()) {
                throw new IllegalStateException("Set marketplace S3 endpoint, bucket and access credentials.");
            }
            this.presigner = S3Presigner.builder()
                .endpointOverride(URI.create(properties.getEndpoint()))
                .region(Region.of(properties.getRegion()))
                .credentialsProvider(StaticCredentialsProvider.create(
                    AwsBasicCredentials.create(properties.getAccessKey(), properties.getSecretKey())))
                .serviceConfiguration(S3Configuration.builder().pathStyleAccessEnabled(properties.isPathStyleAccess())
                    .checksumValidationEnabled(false).build())
                .build();
        } else {
            this.presigner = null;
        }
    }

    public String save(String filename, byte[] bytes, String mimeType) throws IOException {
        Path localFile = localFile(filename);
        if (presigner != null) {
            client.putObject(request -> request.bucket(bucket).key(OBJECT_PREFIX + filename).contentType(mimeType),
                RequestBody.fromBytes(bytes));
        } else {
            Files.createDirectories(localRoot);
            Files.write(localFile, bytes, StandardOpenOption.CREATE_NEW);
        }
        return "/api/v1/media/marketplace/" + filename;
    }

    public URI remoteUrl(String filename) {
        localFile(filename);
        return signedUrl(OBJECT_PREFIX + filename);
    }

    public URI productImageUrl(long productId, Long variantId, String filename) {
        localFile(filename);
        String scope = variantId == null ? "gallery" : "variants/" + variantId;
        return signedUrl("products/" + productId + "/" + scope + "/" + filename);
    }

    private URI signedUrl(String objectKey) {
        if (presigner == null) return null;
        return URI.create(presigner.presignGetObject(request -> request
            .signatureDuration(Duration.ofHours(1))
            .getObjectRequest(get -> get.bucket(bucket).key(objectKey))).url().toString());
    }

    public Path localFile(String filename) {
        if (!filename.matches("[a-zA-Z0-9._-]+") || filename.equals(".") || filename.equals("..")) {
            throw new IllegalArgumentException("Invalid marketplace media filename");
        }
        return localRoot.resolve(filename);
    }

    public String provider() { return presigner == null ? "LOCAL" : "S3"; }
    public String bucket() { return bucket; }

    @PreDestroy
    void close() {
        if (presigner != null) presigner.close();
    }
}
