package com.nabz.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nabz.config.NabzProperties;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.time.Duration;
import java.util.List;
import java.util.Map;

/**
 * Calls Google's Gemini API and asks for JSON that matches {@link NoteSummary} exactly
 * (structured output via responseSchema), so there is no fragile text parsing.
 */
@Component
public class GeminiClient {

    static final String SYSTEM_PROMPT = """
            You summarise clinic intake notes for busy front-desk staff and doctors in India.
            Rules:
            - Only use information that is written in the notes. If something is not mentioned, leave the list empty
              or write "Not mentioned". Never invent symptoms, medicines, allergies or durations.
            - Do NOT diagnose and do NOT suggest treatment. You are summarising, not advising.
            - Notes may mix Hindi and English (Hinglish). Translate to plain English.
            - oneLiner: at most 12 words, e.g. "Fever and cough for 3 days, allergic to penicillin".
            - triage is a suggestion for queue ordering only:
                URGENT  = possible emergency signs (chest pain, breathing difficulty, fainting, seizure, heavy bleeding,
                          stroke signs, severe allergic reaction, self-harm, very high fever, severe pain in a child or pregnancy)
                SOON    = should be seen promptly (fever, vomiting, worsening symptoms, pregnancy, infants, elderly with new symptoms)
                ROUTINE = everything else (check-ups, follow-ups, mild long-standing issues)
              When unsure between two levels, choose the higher one.
            - triageReason: one short sentence quoting the words in the notes that led to the level.
            - followUps: only follow-up actions explicitly written in the doctor's notes.
            """;

    private static final Map<String, Object> STRING = Map.of("type", "STRING");
    private static final Map<String, Object> STRING_LIST = Map.of("type", "ARRAY", "items", STRING);

    static final Map<String, Object> RESPONSE_SCHEMA = Map.of(
            "type", "OBJECT",
            "properties", Map.of(
                    "oneLiner", STRING,
                    "chiefComplaint", STRING,
                    "symptoms", STRING_LIST,
                    "duration", STRING,
                    "medications", STRING_LIST,
                    "allergies", STRING_LIST,
                    "redFlags", STRING_LIST,
                    "followUps", STRING_LIST,
                    "triage", Map.of("type", "STRING", "enum", List.of("ROUTINE", "SOON", "URGENT")),
                    "triageReason", STRING),
            "required", List.of("oneLiner", "chiefComplaint", "symptoms", "medications", "allergies",
                    "redFlags", "followUps", "triage", "triageReason"));

    private final NabzProperties.Gemini config;
    private final ObjectMapper mapper;
    private final RestClient http;

    public GeminiClient(NabzProperties props, ObjectMapper mapper) {
        this.config = props.gemini();
        this.mapper = mapper;
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(5));
        factory.setReadTimeout(Duration.ofSeconds(Math.max(5, config.timeoutSeconds())));
        this.http = RestClient.builder()
                .baseUrl("https://generativelanguage.googleapis.com/v1beta")
                .requestFactory(factory)
                .build();
    }

    public boolean enabled() {
        return config.enabled();
    }

    public NoteSummary summarise(String anonymisedNotes) throws Exception {
        Map<String, Object> body = Map.of(
                "systemInstruction", Map.of("parts", List.of(Map.of("text", SYSTEM_PROMPT))),
                "contents", List.of(Map.of("role", "user", "parts", List.of(Map.of("text", anonymisedNotes)))),
                "generationConfig", Map.of(
                        "temperature", 0.1,
                        "responseMimeType", "application/json",
                        "responseSchema", RESPONSE_SCHEMA));

        JsonNode response = http.post()
                .uri("/models/{model}:generateContent", config.model())
                .header("x-goog-api-key", config.apiKey())
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .retrieve()
                .body(JsonNode.class);

        JsonNode text = response == null ? null
                : response.path("candidates").path(0).path("content").path("parts").path(0).path("text");
        if (text == null || text.isMissingNode() || text.asText().isBlank()) {
            throw new IllegalStateException("Empty response from Gemini");
        }
        return mapper.readValue(text.asText(), NoteSummary.class);
    }
}
