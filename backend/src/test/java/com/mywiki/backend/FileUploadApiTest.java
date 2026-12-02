package com.mywiki.backend;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.test.web.servlet.MvcResult;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Base64;
import java.util.Comparator;

import static org.hamcrest.Matchers.matchesPattern;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@Sql({"file:sql/schema.sql", "classpath:test-data.sql"})
@TestPropertySource(properties = "app.upload-dir=target/test-uploads")
class FileUploadApiTest extends BaseApiTest {

    private static final Path UPLOAD_DIR = Path.of("target/test-uploads");
    private static final long MAX_SIZE = 5 * 1024 * 1024;

    // 1x1 PNG：只用于验证落盘与静态回读，不参与图片解码
    private static final byte[] PNG = Base64.getDecoder().decode(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=");

    @BeforeEach
    void cleanUploadDir() throws IOException {
        if (Files.exists(UPLOAD_DIR)) {
            try (var walk = Files.walk(UPLOAD_DIR)) {
                walk.sorted(Comparator.reverseOrder()).forEach(p -> {
                    try {
                        Files.delete(p);
                    } catch (IOException ignored) {
                        // 清理失败不影响测试主体，下一次运行会继续覆盖
                    }
                });
            }
        }
        Files.createDirectories(UPLOAD_DIR);
    }

    private MockMultipartFile file(String originalName, String contentType, byte[] bytes) {
        return new MockMultipartFile("file", originalName, contentType, bytes);
    }

    @Test
    void 未登录上传返回401() throws Exception {
        mockMvc.perform(multipart("/uploads")
                        .file(file("a.png", "image/png", PNG)))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value(10006));
    }

    @Test
    void 合法PNG上传并可通过返回URL回读() throws Exception {
        String token = login("alice");

        MvcResult result = mockMvc.perform(multipart("/uploads")
                        .file(file("a.png", "image/png", PNG))
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.data.url", startsWith("/api/uploads/")))
                .andReturn();

        String url = JsonPath.read(result.getResponse().getContentAsString(), "$.data.url");
        String staticPath = url.substring("/api".length());

        mockMvc.perform(get(staticPath))
                .andExpect(status().isOk())
                .andExpect(content().bytes(PNG));
    }

    @Test
    void 文本文件伪装成PNG被拒绝() throws Exception {
        String token = login("alice");
        mockMvc.perform(multipart("/uploads")
                        .file(file("fake.png", "image/png", "not an image".getBytes(StandardCharsets.UTF_8)))
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value(10018));
    }

    @Test
    void 空文件被拒绝() throws Exception {
        String token = login("alice");
        mockMvc.perform(multipart("/uploads")
                        .file(file("empty.png", "image/png", new byte[0]))
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value(10020));
    }

    @Test
    void 超过5MB被拒绝() throws Exception {
        String token = login("alice");
        mockMvc.perform(multipart("/uploads")
                        .file(file("big.png", "image/png", new byte[(int) MAX_SIZE + 1]))
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value(10019));
    }

    @Test
    void jpg_gif_webp都可以上传() throws Exception {
        String token = login("alice");
        byte[] jpg = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 0, 0};
        byte[] gif = "GIF89a".getBytes(StandardCharsets.US_ASCII);
        byte[] webp = concat("RIFF".getBytes(StandardCharsets.US_ASCII), new byte[4],
                "WEBP".getBytes(StandardCharsets.US_ASCII));

        for (Object[] item : new Object[][]{
                {"a.jpg", "image/jpeg", jpg},
                {"a.gif", "image/gif", gif},
                {"a.webp", "image/webp", webp},
        }) {
            mockMvc.perform(multipart("/uploads")
                            .file(file((String) item[0], (String) item[1], (byte[]) item[2]))
                            .header("Authorization", "Bearer " + token))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value(0));
        }
    }

    @Test
    void 原文件名里的路径字符不会进入落盘路径() throws Exception {
        String token = login("alice");
        mockMvc.perform(multipart("/uploads")
                        .file(file("../../evil.png", "image/png", PNG))
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.url", matchesPattern(
                        "/api/uploads/\\d{4}/\\d{2}/[0-9a-f-]{36}\\.png")))
                .andExpect(jsonPath("$.data.url", not(org.hamcrest.Matchers.containsString("evil"))));
    }

    private static byte[] concat(byte[]... parts) {
        int len = 0;
        for (byte[] p : parts) {
            len += p.length;
        }
        byte[] out = new byte[len];
        int offset = 0;
        for (byte[] p : parts) {
            System.arraycopy(p, 0, out, offset, p.length);
            offset += p.length;
        }
        return out;
    }
}
