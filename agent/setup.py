"""Create (once) or update the agent and its environment.

Run this once before using run.py, and again whenever you change system_prompt.md
or the settings below. IDs are stored in agent_config.json next to this file.

    python setup.py          # web tools off (default)
    python setup.py --web    # web search/fetch on; sandbox gets full internet access
"""

import argparse
import json
from pathlib import Path

import anthropic

HERE = Path(__file__).parent
CONFIG_FILE = HERE / "agent_config.json"

AGENT_NAME = "Nati All-Purpose Agent"
MODEL = {"id": "claude-opus-5-5", "effort": "high"}

PACKAGES = {
    "type": "packages",
    "apt": ["ffmpeg", "imagemagick", "fonts-dejavu", "fonts-noto-core"],
    "pip": [
        "moviepy",
        "pillow",
        "python-docx",
        "python-pptx",
        "openpyxl",
        "reportlab",
        "matplotlib",
        "pandas",
        "gTTS",
    ],
}


def tools(web: bool) -> list[dict]:
    return [
        {
            "type": "agent_toolset_20260401",
            "default_config": {"enabled": True, "permission_policy": {"type": "auto"}},
            "configs": [
                {"name": "web_fetch", "enabled": web},
                {"name": "web_search", "enabled": web},
            ],
        }
    ]


def networking(web: bool) -> dict:
    if web:
        # Web tools need reachable hosts; sites are not known in advance, so the
        # whole sandbox gets full internet access. Keep secrets out of uploads.
        return {"type": "unrestricted"}
    return {"type": "limited", "allow_package_managers": True}


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--web", action="store_true", help="enable web search and fetch")
    args = parser.parse_args()

    client = anthropic.Anthropic()
    config = json.loads(CONFIG_FILE.read_text()) if CONFIG_FILE.exists() else {}
    system = (HERE / "system_prompt.md").read_text(encoding="utf-8")
    env_config = {"type": "cloud", "networking": networking(args.web), "packages": PACKAGES}

    if "environment_id" in config:
        client.beta.environments.update(config["environment_id"], config=env_config)
        print(f"Updated environment {config['environment_id']}")
    else:
        env = client.beta.environments.create(name="nati-agent-env", config=env_config)
        config["environment_id"] = env.id
        print(f"Created environment {env.id}")

    if "agent_id" in config:
        agent = client.beta.agents.update(
            config["agent_id"], model=MODEL, system=system, tools=tools(args.web)
        )
        print(f"Updated agent {agent.id} -> version {agent.version}")
    else:
        agent = client.beta.agents.create(
            name=AGENT_NAME, model=MODEL, system=system, tools=tools(args.web)
        )
        config["agent_id"] = agent.id
        print(f"Created agent {agent.id} (version {agent.version})")

    config["web"] = args.web
    CONFIG_FILE.write_text(json.dumps(config, indent=2))
    print(f"Saved {CONFIG_FILE.name}. Web tools: {'on' if args.web else 'off'}")


if __name__ == "__main__":
    main()
