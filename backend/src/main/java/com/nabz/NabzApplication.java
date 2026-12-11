package com.nabz;

import com.nabz.config.NabzProperties;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableAsync
@EnableScheduling
@EnableConfigurationProperties(NabzProperties.class)
public class NabzApplication {
    public static void main(String[] args) {
        SpringApplication.run(NabzApplication.class, args);
    }
}
