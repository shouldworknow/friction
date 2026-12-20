# Friction

Friction helps developers understand and improve how humans and AI agents experience software.

## Language

### Experiencing software

**Actor**

A person or AI agent interacting with software.

**System**

The software an **Actor** interacts with. Its boundaries depend on the scope of the **Investigation**.

**Interface**

A means through which an **Actor** interacts with a **System**. A system can expose multiple interfaces.

**Experience**

What it’s like for an **Actor** to interact with a **System**. Experience is individual, even when actors share the same goal.

**Context**

The circumstances surrounding an **Experience**, including the actor’s prior knowledge, available tools, permissions, and the state of the system.

**Friction**

Anything about an **Experience** that gets in an **Actor**’s way.

### Pursuing goals

**Goal**

What an **Actor** wants to accomplish. A goal can contribute to other goals.

**Instructions**

Guidance given to an **Actor** about how to pursue a **Goal**. Following an instruction can also be a **Success criterion**.

**Success criterion**

A condition used to determine whether a **Goal** has been accomplished.

**Action**

Something an **Actor** does while interacting with a **System**. An action can contribute to multiple goals.

**Outcome**

What happens as a result of an **Action**, whether intended or not.

**Feedback**

What a **System** communicates to an **Actor** about an **Action**. Feedback can be absent, incomplete, or inconsistent with the actual **Outcome**.

### Investigating experiences

**Investigation**

An effort to understand how an **Actor** experiences a **System**. An investigation can draw on existing **Evidence**, new **Runs**, or both.

**Scenario**

A description of a situation we want to explore. It can specify a **Goal**, **Instructions**, **Success criteria**, and relevant aspects of the **Context**.

**Run**

A single execution of a **Scenario** as part of an **Investigation**. A run waits to start, runs, then finishes or is interrupted before it finishes, keeping its **Evidence** either way. Whether its **Actor** accomplished the **Goal** is a separate matter.

**Step**

One **Action** of an **Actor** in a **Run**, with the **Feedback** it received. Steps are numbered in the order they happened.

### Making sense of evidence

**Record**

A verbatim capture of part of an **Experience**, such as an **Action**, the **Feedback** it received or a screenshot. A record preserves what happened without interpretation.

**Observation**

Something directly observable in an **Experience** or a **Record** of it. This can include the absence of an expected **Action** when there is sufficient evidence to establish it.

**Evidence**

Information that supports or challenges a **Finding** or **Hypothesis**. This can include observations, reported experiences, and other relevant information.

**Finding**

Something discovered during an **Investigation** that is worth bringing to someone’s attention. It may be a single **Observation**, a recurring pattern, or an interpretation supported by **Evidence**.

**Hypothesis**

A possible explanation for a **Finding** that can be investigated. A confirmed hypothesis can become a finding in its own right.

**Recommendation**

A suggested course of action informed by one or more **Findings**.

### Understanding change

**Change**

A modification that may affect how an **Actor** experiences a **System**.

**Baseline**

A reference point against which an **Experience** is compared.

**Comparison**

An examination of similarities and differences between **Experiences** or relative to a **Baseline**.

**Evaluation**

An assessment against one or more criteria. An evaluation can remain inconclusive and be revisited as new **Evidence** emerges.

**Improvement**

A change for the better in a particular aspect of an **Actor**’s **Experience**.

**Regression**

A change for the worse in a particular aspect of an **Actor**’s **Experience**.
