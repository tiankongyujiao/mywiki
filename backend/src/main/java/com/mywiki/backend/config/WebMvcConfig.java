package com.mywiki.backend.config;

import com.mywiki.backend.interceptor.JwtInterceptor;
import com.mywiki.backend.resolver.CurrentUserArgumentResolver;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.CacheControl;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.nio.file.Path;
import java.time.Duration;
import java.util.List;



@Configuration
public class WebMvcConfig implements WebMvcConfigurer {
    private final JwtInterceptor jwtInterceptor;
    private final CurrentUserArgumentResolver resolver;
    private final Path uploadDir;

    public WebMvcConfig(
            JwtInterceptor jwtInterceptor,
            CurrentUserArgumentResolver resolver,
            @Value("${app.upload-dir:uploads}") String uploadDir
    ) {
        this.jwtInterceptor = jwtInterceptor;
        this.resolver = resolver;
        this.uploadDir = Path.of(uploadDir).toAbsolutePath().normalize();
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(jwtInterceptor)
                .addPathPatterns(
                        "/articles",
                        "/articles/**",
                        "/users/me",
                        "/categories",
                        "/categories/**",
                        "/tags",
                        "/tags/**",
                        // 精确路径只匹配上传接口；GET /uploads/** 静态文件不走拦截器
                        "/uploads"
                );
    }

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        String location = uploadDir.toUri().toString();
        if (!location.endsWith("/")) {
            location += "/";
        }
        // 文件名是 UUID，内容不可变，可以放心长缓存
        registry.addResourceHandler("/uploads/**")
                .addResourceLocations(location)
                .setCacheControl(CacheControl.maxAge(Duration.ofDays(365)).cachePublic().immutable());
    }

    @Override
    public void addArgumentResolvers(List<HandlerMethodArgumentResolver> resolvers) {
        resolvers.add(resolver);
    }
}