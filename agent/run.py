"""Talk to the agent from the command line.

    python run.py "כתוב מאמר על ..."
    python run.py "ערוך את הסרטון: חתוך את 10 השניות הראשונות" -f video.mp4
    python run.py                     # start with an empty prompt and type

After each answer you can type a follow-up in the same session (empty line or
"exit" to quit). Files the agent saves are downloaded to outputs/<session-id>/.
"""

import argparse
import json
import sys
from pathlib import Path

import anthropic

HERE = Path(__file__).parent
CONFIG_FILE = HERE / "agent_config.json"
OUTPUTS_DIR = HERE / "outputs"


def load_config() -> dict:
    if not CONFIG_FILE.exists():
        sys.exit("agent_config.json not found - run `python setup.py` first.")
    return json.loads(CONFIG_FILE.read_text())


def upload_files(client: anthropic.Anthropic, paths: list[str]) -> list[dict]:
    resources = []
    for p in paths:
        path = Path(p)
        if not path.is_file():
            sys.exit(f"File not found: {p}")
        print(f"Uploading {path.name} ...")
        with path.open("rb") as f:
            uploaded = client.beta.files.upload(file=(path.name, f))
        resources.append(
            {"type": "file", "file_id": uploaded.id, "mount_path": f"/{path.name}"}
        )
    return resources


def ask_permission(event) -> str:
    """The server paused a tool call it could not judge on its own - ask the person."""
    print(f"\n[Agent wants to run {event.name}]")
    print(json.dumps(event.input, ensure_ascii=False, indent=2)[:2000])
    answer = input("Allow? [y/N] ").strip().lower()
    return "allow" if answer in ("y", "yes", "כן") else "deny"


def run_turn(client: anthropic.Anthropic, session_id: str, text: str) -> bool:
    """Send one message and stream until the agent is done. Returns False if the session ended."""
    with client.beta.sessions.events.stream(session_id=session_id) as stream:
        client.beta.sessions.events.send(
            session_id=session_id,
            events=[{"type": "user.message", "content": [{"type": "text", "text": text}]}],
        )
        for event in stream:
            if event.type == "agent.message":
                for block in event.content:
                    if block.type == "text":
                        print(block.text, end="", flush=True)
            elif event.type in ("agent.tool_use", "agent.mcp_tool_use"):
                print(f"\n  · {event.name}", flush=True)
                if event.evaluated_permission == "ask":
                    client.beta.sessions.events.send(
                        session_id=session_id,
                        events=[{
                            "type": "user.tool_confirmation",
                            "tool_use_id": event.id,
                            "result": ask_permission(event),
                        }],
                    )
            elif event.type == "session.error":
                print(f"\n[error] {event}", file=sys.stderr)
            elif event.type == "session.status_idle":
                reason = event.stop_reason.type
                if reason == "requires_action":
                    continue  # waiting on a confirmation we are sending
                if reason == "budget_reached":
                    print("\n[Session budget reached - raise it with --budget next time.]")
                print()
                return True
            elif event.type == "session.status_terminated":
                print("\n[Session ended]")
                return False
    return True


def download_outputs(client: anthropic.Anthropic, session_id: str, seen: set[str]) -> None:
    import time

    target = OUTPUTS_DIR / session_id
    for attempt in range(3):
        files = client.beta.files.list(scope_id=session_id, betas=["managed-agents-2026-04-01"])
        new = [f for f in files.data if f.id not in seen]
        if new or attempt == 2:
            break
        time.sleep(2)  # outputs appear a few seconds after the turn ends
    for f in new:
        target.mkdir(parents=True, exist_ok=True)
        client.beta.files.download(f.id).write_to_file(target / f.filename)
        seen.add(f.id)
        print(f"  ⬇ saved {target / f.filename}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("task", nargs="?", help="what the agent should do")
    parser.add_argument("-f", "--file", action="append", default=[], help="file to upload (repeatable)")
    parser.add_argument("--budget", type=float, default=5.0, help="max spend for this session in USD (default 5)")
    args = parser.parse_args()

    config = load_config()
    client = anthropic.Anthropic()

    session = client.beta.sessions.create(
        agent=config["agent_id"],
        environment_id=config["environment_id"],
        resources=upload_files(client, args.file),
        budget={
            "type": "limit",
            "max_list_cost": {"amount": str(int(args.budget * 100)), "currency": "USD"},
        },
    )
    print(f"Session {session.id}")
    print(f"Live view: https://platform.claude.com/workspaces/default/sessions/{session.id}\n")

    text = args.task or input("> ").strip()
    seen: set[str] = set()
    while text and text.lower() not in ("exit", "quit", "יציאה"):
        alive = run_turn(client, session.id, text)
        download_outputs(client, session.id, seen)
        if not alive:
            break
        text = input("\n> ").strip()


if __name__ == "__main__":
    main()
