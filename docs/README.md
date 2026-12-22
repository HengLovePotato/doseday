# Doseday documentation

The docs follow the [Diátaxis](https://diataxis.fr/) framework: pick the kind of help you need.

| Kind              | For when you want to…           | Documents                                                                                                                        |
| ----------------- | ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| **Tutorial**      | learn by doing, start to finish | [Your first day with Doseday](TUTORIAL.md)                                                                                       |
| **How-to guides** | get a specific task done        | [How-to guides](HOW-TO.md): run locally or with Docker, add a migration, export OpenAPI, run the tests, deploy                   |
| **Reference**     | look something up               | [API reference](API.md) · [`openapi.yaml`](openapi.yaml) · [Database](DATABASE.md) · [Configuration](../README.md#configuration) |
| **Explanation**   | understand how and why          | [Architecture](ARCHITECTURE.md) · [Decision records](adr/README.md)                                                              |

## Diagrams

All diagrams are Mermaid sources in [`diagrams/`](diagrams) with rendered SVGs next to them, and are
embedded where they are discussed.

| Diagram                  | Source                                                    | Rendered                               | Discussed in                                                    |
| ------------------------ | --------------------------------------------------------- | -------------------------------------- | --------------------------------------------------------------- |
| Entity-relationship      | [erd.mmd](diagrams/erd.mmd)                               | [SVG](diagrams/erd.svg)                | [DATABASE](DATABASE.md)                                         |
| Data flow, level 0       | [dfd-level0.mmd](diagrams/dfd-level0.mmd)                 | [SVG](diagrams/dfd-level0.svg)         | [ARCHITECTURE](ARCHITECTURE.md#data-flow)                       |
| Data flow, level 1       | [dfd-level1.mmd](diagrams/dfd-level1.mmd)                 | [SVG](diagrams/dfd-level1.svg)         | [ARCHITECTURE](ARCHITECTURE.md#data-flow)                       |
| C4 context               | [c4-context.mmd](diagrams/c4-context.mmd)                 | [SVG](diagrams/c4-context.svg)         | [ARCHITECTURE](ARCHITECTURE.md#c4-level-1-system-context)       |
| C4 container             | [c4-container.mmd](diagrams/c4-container.mmd)             | [SVG](diagrams/c4-container.svg)       | [ARCHITECTURE](ARCHITECTURE.md#c4-level-2-containers)           |
| C4 component (API)       | [c4-component.mmd](diagrams/c4-component.mmd)             | [SVG](diagrams/c4-component.svg)       | [ARCHITECTURE](ARCHITECTURE.md#c4-level-3-api-components)       |
| Sequence: sign in        | [sequence-auth.mmd](diagrams/sequence-auth.mmd)           | [SVG](diagrams/sequence-auth.svg)      | [ARCHITECTURE](ARCHITECTURE.md#sign-in)                         |
| Sequence: take a dose    | [sequence-take-dose.mmd](diagrams/sequence-take-dose.mmd) | [SVG](diagrams/sequence-take-dose.svg) | [ARCHITECTURE](ARCHITECTURE.md#take-a-scheduled-dose-core-flow) |
| Sequence: as-needed dose | [sequence-as-needed.mmd](diagrams/sequence-as-needed.mmd) | [SVG](diagrams/sequence-as-needed.svg) | [ARCHITECTURE](ARCHITECTURE.md#take-a-scheduled-dose-core-flow) |
| State: scheduled dose    | [state-dose.mmd](diagrams/state-dose.mmd)                 | [SVG](diagrams/state-dose.svg)         | [ARCHITECTURE](ARCHITECTURE.md#dose-state-machine)              |
| Deployment               | [deployment.mmd](diagrams/deployment.mmd)                 | [SVG](diagrams/deployment.svg)         | [ARCHITECTURE](ARCHITECTURE.md#deployment)                      |

To re-render after editing a source (Mermaid CLI installed outside the repo):

```bash
npx -p @mermaid-js/mermaid-cli mmdc -i docs/diagrams/erd.mmd -o docs/diagrams/erd.svg -b white -t neutral
```
