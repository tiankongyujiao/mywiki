package com.mywiki.backend.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import lombok.Data;

import java.util.List;

@Data
public class ArticleCreateDTO {
    @NotBlank(message = "标题不能为空")
    @Size(
        max = 50,
        message = "标题长度不能超过50个字符"
    )
    private String title;

    // 与 article.content 的 MEDIUMTEXT 容量匹配；前端同步显示字数并在提交前拦截
    @NotBlank(message = "内容不能为空")
    @Size(max = 100000, message = "内容长度不能超过100000个字符")
    private String content;

    // 所属分类，可为空
    private Long categoryId;

    // 标签名列表，可为空；不存在的标签会自动创建
    private List<String> tags;

    @NotBlank(message = "状态不能为空")
    private String status;
}
