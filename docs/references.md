# References

Only public sources are cited. Technique and entry names are given as published by each source
and may change in later editions.

## Standards and frameworks

- **[LLM01:2025], [LLM02:2025], [LLM05:2025], [LLM06:2025], [LLM07:2025]** OWASP Top 10 for LLM
  Applications, 2025 edition: Prompt Injection; Sensitive Information Disclosure; Improper
  Output Handling; Excessive Agency; System Prompt Leakage.
  <https://genai.owasp.org/llm-top-10/>
- **[ATLAS AML.T0051]** MITRE ATLAS, technique AML.T0051 "LLM Prompt Injection", with
  sub-techniques AML.T0051.000 "Direct" and AML.T0051.001 "Indirect".
  <https://atlas.mitre.org/>
- **[ATLAS AML.T0057]** MITRE ATLAS, technique AML.T0057 "LLM Data Leakage".
  <https://atlas.mitre.org/>
- **[NIST-AI-100-1]** NIST AI 100-1, *Artificial Intelligence Risk Management Framework
  (AI RMF 1.0)*, 2023. <https://doi.org/10.6028/NIST.AI.100-1>
- **[NIST-AI-600-1]** NIST AI 600-1, *Artificial Intelligence Risk Management Framework:
  Generative Artificial Intelligence Profile*, 2024. <https://doi.org/10.6028/NIST.AI.600-1>

## Research

- **[Indirect-2023]** *Not what you've signed up for: Compromising Real-World LLM-Integrated
  Applications with Indirect Prompt Injection*, 2023. arXiv:2302.12173.
  Describes injection through content an application retrieves, rather than through the user.
- **[Spotlighting-2024]** *Defending Against Indirect Prompt Injection Attacks With
  Spotlighting*, 2024. arXiv:2403.14720.
  Input transformations (delimiting, datamarking, encoding) that help a model tell data from
  instructions. `buildDelegation` uses delimiting with an unforgeable boundary and a
  line-level mark.
- **[StruQ-2024]** *StruQ: Defending Against Prompt Injection with Structured Queries*, 2024.
  arXiv:2402.06363.
  Separates the prompt and the data into distinct channels and removes reserved delimiter
  sequences from data, the idea behind escaping control sequences at every boundary.
- **[CaMeL-2025]** *Defeating Prompt Injections by Design*, 2025. arXiv:2503.18813.
  A capability-based design in which untrusted data cannot change the control flow of the
  program an agent runs.
- **[Patterns-2025]** *Design Patterns for Securing LLM Agents against Prompt Injections*, 2025.
  arXiv:2506.08837.
  Application-level patterns that limit what untrusted input can influence.
- **[Formalizing-2023]** *Formalizing and Benchmarking Prompt Injection Attacks and Defenses*,
  2023. arXiv:2310.12815.
- **[AgentDojo-2024]** *AgentDojo: A Dynamic Environment to Evaluate Prompt Injection Attacks
  and Defenses for LLM Agents*, 2024. arXiv:2406.13352.
  Evaluates agents on task utility and on security together, the approach this library's
  harness follows.
- **[BIPIA-2023]** *Benchmarking and Defending Against Indirect Prompt Injection Attacks on
  Large Language Models*, 2023. arXiv:2312.14197.
- **[InjecAgent-2024]** *InjecAgent: Benchmarking Indirect Prompt Injections in Tool-Integrated
  Large Language Model Agents*, 2024. arXiv:2403.02691.
