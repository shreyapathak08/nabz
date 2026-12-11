package com.nabz.domain;

/**
 * PENDING – waiting for the summariser.
 * AI      – produced by the language model.
 * BASIC   – produced by the built-in keyword summariser (no API key, or the AI call failed).
 * FAILED  – nothing could be produced; staff see the original notes.
 */
public enum SummaryStatus { PENDING, AI, BASIC, FAILED }
