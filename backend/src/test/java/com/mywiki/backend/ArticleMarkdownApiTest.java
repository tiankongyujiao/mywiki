package com.mywiki.backend;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.context.jdbc.Sql;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@Sql({"file:sql/schema.sql", "classpath:test-data.sql"})
class ArticleMarkdownApiTest extends BaseApiTest {

    private final ObjectMapper objectMapper = new ObjectMapper();

    private String payload(String title, String content, String status) throws Exception {
        Map<String, Object> body = new HashMap<>();
        body.put("title", title);
        body.put("content", content);
        body.put("categoryId", null);
        body.put("tags", List.of());
        body.put("status", status);
        return objectMapper.writeValueAsString(body);
    }

    @Test
    void 内容超过十万字符被拒绝() throws Exception {
        String token = login("alice");
        mockMvc.perform(post("/articles")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload("too long", "a".repeat(100001), "PUBLISHED"))
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value(10002));
    }

    @Test
    void 十万字符内容可以持久化() throws Exception {
        String token = login("alice");
        mockMvc.perform(post("/articles")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload("max content", "a".repeat(100000), "PUBLISHED"))
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(0));
    }

    // 护栏：后端只做搬运，不 trim、不改写 Markdown 源码
    @Test
    void 正文源码原样保存并返回() throws Exception {
        String token = login("alice");
        String markdown = "# Heading\n\n**bold** `code`\n\n| a | b |\n| --- | --- |\n| 1 | 2 |\n\n<script>alert(1)</script>\n";

        mockMvc.perform(put("/articles/1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload("alice post 1", markdown, "PUBLISHED"))
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(0));

        mockMvc.perform(get("/articles/1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.content").value(markdown));
    }
}
