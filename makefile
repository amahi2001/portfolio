.PHONY: init run-dev
init:
	bun run build

run-dev:
	bun run dev

.PHONY: design-tools
design-tools:
	bunx impeccable@4.11.0 install --providers=codex --scope=project --yes
