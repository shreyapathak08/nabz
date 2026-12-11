package com.nabz.ai;

import com.nabz.domain.Triage;
import org.springframework.stereotype.Component;

import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Keyword-based summariser used when no AI key is configured or the AI call fails.
 * Deliberately conservative: it only lifts out what is literally written, and leans
 * towards a higher triage level when a red-flag phrase appears.
 * Understands common Hinglish words too (bukhar, khansi, saans, chakkar...).
 */
@Component
public class BasicSummarizer {

    private static final Map<String, String> RED_FLAGS = new LinkedHashMap<>();
    private static final Map<String, String> SOON_FLAGS = new LinkedHashMap<>();
    private static final Map<String, String> SYMPTOMS = new LinkedHashMap<>();
    private static final List<String> MEDICINES = List.of(
            "paracetamol", "dolo", "crocin", "calpol", "ibuprofen", "brufen", "combiflam", "aspirin",
            "metformin", "glimepiride", "insulin", "amlodipine", "telmisartan", "losartan", "atorvastatin",
            "rosuvastatin", "thyroxine", "thyronorm", "eltroxin", "pantoprazole", "pan 40", "omeprazole",
            "rantac", "ranitidine", "cetirizine", "levocetirizine", "montelukast", "azithromycin",
            "amoxicillin", "augmentin", "ciprofloxacin", "salbutamol", "asthalin", "inhaler", "ors",
            "vitamin d", "iron tablets", "folic acid", "clopidogrel", "warfarin", "prednisolone");

    static {
        RED_FLAGS.put("chest pain", "Chest pain");
        RED_FLAGS.put("chest tightness", "Chest tightness");
        RED_FLAGS.put("shortness of breath", "Shortness of breath");
        RED_FLAGS.put("breathless", "Breathlessness");
        RED_FLAGS.put("difficulty breathing", "Difficulty breathing");
        RED_FLAGS.put("saans", "Breathing difficulty (saans)");
        RED_FLAGS.put("faint", "Fainting");
        RED_FLAGS.put("unconscious", "Loss of consciousness");
        RED_FLAGS.put("seizure", "Seizure");
        RED_FLAGS.put("fits", "Seizure (fits)");
        RED_FLAGS.put("slurred", "Slurred speech");
        RED_FLAGS.put("face droop", "Facial droop");
        RED_FLAGS.put("one side weak", "One-sided weakness");
        RED_FLAGS.put("vomiting blood", "Vomiting blood");
        RED_FLAGS.put("blood in vomit", "Vomiting blood");
        RED_FLAGS.put("black stool", "Black stools");
        RED_FLAGS.put("heavy bleeding", "Heavy bleeding");
        RED_FLAGS.put("severe bleeding", "Severe bleeding");
        RED_FLAGS.put("swelling of lips", "Lip/face swelling");
        RED_FLAGS.put("swollen lips", "Lip/face swelling");
        RED_FLAGS.put("suicid", "Mentions self-harm");
        RED_FLAGS.put("worst headache", "Sudden severe headache");
        RED_FLAGS.put("104", "Very high fever");
        RED_FLAGS.put("105", "Very high fever");

        SOON_FLAGS.put("fever", "Fever");
        SOON_FLAGS.put("bukhar", "Fever (bukhar)");
        SOON_FLAGS.put("vomit", "Vomiting");
        SOON_FLAGS.put("ulti", "Vomiting (ulti)");
        SOON_FLAGS.put("pregnan", "Pregnancy");
        SOON_FLAGS.put("worsening", "Worsening symptoms");
        SOON_FLAGS.put("getting worse", "Worsening symptoms");
        SOON_FLAGS.put("severe", "Described as severe");
        SOON_FLAGS.put("infant", "Infant");
        SOON_FLAGS.put("baby", "Infant/baby");
        SOON_FLAGS.put("wound", "Wound");
        SOON_FLAGS.put("dehydrat", "Possible dehydration");
        SOON_FLAGS.put("dizz", "Dizziness");
        SOON_FLAGS.put("chakkar", "Dizziness (chakkar)");

        SYMPTOMS.put("fever", "Fever");
        SYMPTOMS.put("bukhar", "Fever");
        SYMPTOMS.put("cough", "Cough");
        SYMPTOMS.put("khansi", "Cough");
        SYMPTOMS.put("cold", "Cold");
        SYMPTOMS.put("sore throat", "Sore throat");
        SYMPTOMS.put("headache", "Headache");
        SYMPTOMS.put("sar dard", "Headache");
        SYMPTOMS.put("body ache", "Body ache");
        SYMPTOMS.put("back pain", "Back pain");
        SYMPTOMS.put("knee pain", "Knee pain");
        SYMPTOMS.put("joint pain", "Joint pain");
        SYMPTOMS.put("stomach pain", "Stomach pain");
        SYMPTOMS.put("pet dard", "Stomach pain");
        SYMPTOMS.put("acidity", "Acidity");
        SYMPTOMS.put("loose motion", "Loose motions");
        SYMPTOMS.put("diarrh", "Diarrhoea");
        SYMPTOMS.put("vomit", "Vomiting");
        SYMPTOMS.put("nausea", "Nausea");
        SYMPTOMS.put("rash", "Rash");
        SYMPTOMS.put("itch", "Itching");
        SYMPTOMS.put("dizz", "Dizziness");
        SYMPTOMS.put("chakkar", "Dizziness");
        SYMPTOMS.put("fatigue", "Fatigue");
        SYMPTOMS.put("tired", "Tiredness");
        SYMPTOMS.put("weakness", "Weakness");
        SYMPTOMS.put("sneez", "Sneezing");
        SYMPTOMS.put("chest pain", "Chest pain");
        SYMPTOMS.put("breath", "Breathing difficulty");
        SYMPTOMS.put("sugar", "Blood sugar concern");
        SYMPTOMS.put("bp", "Blood pressure concern");
        SYMPTOMS.put("blood pressure", "Blood pressure concern");
        SYMPTOMS.put("burning urin", "Burning urination");
        SYMPTOMS.put("ear pain", "Ear pain");
        SYMPTOMS.put("toothache", "Toothache");
    }

    private static final Pattern DURATION = Pattern.compile(
            "(?i)\\b(since\\s+(yesterday|today|last\\s+\\w+|this\\s+\\w+|morning|night|\\d+\\s+\\w+)|"
                    + "(for\\s+)?(\\d+|one|two|three|four|five|six|seven|a|few)\\s+(day|days|week|weeks|month|months|year|years|hour|hours)"
                    + "|\\d+\\s*(din|hafte|mahine))\\b");
    private static final Pattern ALLERGY = Pattern.compile(
            "(?i)allerg(?:ic|y|ies)\\s+(?:to\\s+)?([a-z0-9][a-z0-9 ]{1,40}?)(?=\\s*[.,;:()\\n\u2013\u2014-]|\\s+(?:and|but|so)\\b|\\s*$)");
    private static final Pattern NO_ALLERGY = Pattern.compile("(?i)\\b(no|nil|none|no known)\\s+(drug\\s+)?allerg");
    private static final Pattern FOLLOW_UP = Pattern.compile(
            "(?i)(follow[- ]?up[^.\\n]*|review (in|after)[^.\\n]*|repeat [^.\\n]*test[^.\\n]*|come back[^.\\n]*)");

    public NoteSummary summarise(String reason, String doctorNotes) {
        String text = ((reason == null ? "" : reason) + "\n" + (doctorNotes == null ? "" : doctorNotes)).trim();
        String lower = text.toLowerCase(Locale.ROOT);

        List<String> redFlags = matches(lower, RED_FLAGS);
        List<String> soonFlags = matches(lower, SOON_FLAGS);
        List<String> symptoms = matches(lower, SYMPTOMS);

        List<String> meds = new ArrayList<>();
        for (String m : MEDICINES) {
            if (Pattern.compile("\\b" + Pattern.quote(m) + "\\b").matcher(lower).find()) meds.add(capitalise(m));
        }

        List<String> allergies = new ArrayList<>();
        if (!NO_ALLERGY.matcher(text).find()) {
            Matcher a = ALLERGY.matcher(text);
            while (a.find()) {
                String what = a.group(1).trim();
                if (!what.isEmpty() && !allergies.contains(capitalise(what))) allergies.add(capitalise(what));
            }
        }

        String duration = null;
        Matcher d = DURATION.matcher(text);
        if (d.find()) duration = d.group().trim();

        List<String> followUps = new ArrayList<>();
        Matcher f = FOLLOW_UP.matcher(doctorNotes == null ? "" : doctorNotes);
        while (f.find()) followUps.add(capitalise(f.group().trim()));

        Triage triage;
        String triageReason;
        if (!redFlags.isEmpty()) {
            triage = Triage.URGENT;
            triageReason = "Mentions " + String.join(", ", redFlags).toLowerCase(Locale.ROOT);
        } else if (!soonFlags.isEmpty()) {
            triage = Triage.SOON;
            triageReason = "Mentions " + String.join(", ", soonFlags).toLowerCase(Locale.ROOT);
        } else {
            triage = Triage.ROUTINE;
            triageReason = "No warning signs mentioned in the notes";
        }

        String complaint = firstSentence(reason);
        StringBuilder one = new StringBuilder(shorten(complaint, 70));
        if (duration != null && !one.toString().toLowerCase(Locale.ROOT).contains(duration.toLowerCase(Locale.ROOT))) {
            one.append(" · ").append(duration);
        }
        if (!allergies.isEmpty()) one.append(" · Allergy: ").append(String.join(", ", allergies));

        return new NoteSummary(one.toString(), complaint, symptoms, duration, meds, allergies, redFlags,
                followUps, triage, triageReason);
    }

    private static List<String> matches(String lower, Map<String, String> dict) {
        LinkedHashSet<String> found = new LinkedHashSet<>();
        dict.forEach((k, label) -> {
            boolean hit = k.matches("\\d+")
                    ? Pattern.compile("\\b" + k + "(\\.\\d)?\\s*(°|deg|f\\b)").matcher(lower).find()
                    : Pattern.compile("\\b" + Pattern.quote(k)).matcher(lower).find();
            if (hit) found.add(label);
        });
        return new ArrayList<>(found);
    }

    private static String firstSentence(String s) {
        if (s == null || s.isBlank()) return "Not mentioned";
        String t = s.trim().split("(?<=[.!?])\\s+|\\n")[0];
        return capitalise(shorten(t.replaceAll("[.!?]+$", ""), 140));
    }

    private static String shorten(String s, int max) {
        return s.length() <= max ? s : s.substring(0, max - 1).trim() + "…";
    }

    private static String capitalise(String s) {
        return s.isEmpty() ? s : Character.toUpperCase(s.charAt(0)) + s.substring(1);
    }
}
