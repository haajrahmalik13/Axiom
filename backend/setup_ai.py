"""Run locally from Set up Axiom AI.command. No HTTP route accepts a key."""

import getpass
import json
import os
import sys
import warnings

import anthropic

from backend import ai_client, ai_usage


def save(key: str, sync: bool) -> None:
    if not key.startswith("sk-ant-") or not key.isascii() or not key.isprintable() or " " in key:
        raise ai_client.Unavailable("Expected a Claude Developer API key beginning with sk-ant-.")
    # Check access to the actual model before replacing a working key.
    # No completion, student record, or message is needed to perform this check.
    try:
        with anthropic.Anthropic(api_key=key, base_url="https://api.anthropic.com",
                                 max_retries=0, timeout=15) as client:
            client.models.retrieve(ai_client.MODEL)
    except anthropic.AuthenticationError:
        raise ai_client.Unavailable("Claude rejected the key. Check the copy or create a new key.") from None
    except (anthropic.NotFoundError, anthropic.PermissionDeniedError):
        raise ai_client.Unavailable(f"Check access to {ai_client.MODEL} in your Claude workspace.") from None
    except anthropic.AnthropicError:
        raise ai_client.Unavailable("Could not verify the key with Claude. Check your connection and try again.") from None
    ai_client.keychain().set_password(ai_client.SERVICE, ai_client.ACCOUNT, json.dumps({"key": key, "sync": sync}))


def main():
    print("PETHS Bulletin · Claude setup\n")
    if not sys.stdin.isatty() or sys.platform != "darwin":
        raise ai_client.Unavailable("Run this shortcut in Terminal on your Mac.")
    if os.getenv("ANTHROPIC_API_KEY") or os.getenv("ANTHROPIC_AUTH_TOKEN"):
        raise ai_client.Unavailable("This shell already sets a Claude credential. Remove that override to use Keychain.")
    print("This Mac runs PETHS Bulletin for everyone signed in to this server.")
    print("Claude API usage can incur charges on your account. Set a spending limit first.")
    print("1  Study Hub only • Send selected posts or topics for quizzes, cards and resource searches.")
    print("2  Study Hub + sync • Also send eligible new emails, class posts and announcements")
    print("   to Claude for dates and categories. Only enable with permission to share that data.")
    print("3  Remove PETHS Bulletin’s saved key from Mac Keychain")
    print("4  Pause live AI and keep the saved key")
    print("5  Resume live AI using the saved settings")
    choice = input("\nChoose 1 to 5, or press Return to cancel > ").strip()
    if choice == "4":
        ai_usage.PAUSE_FILE.touch()
        print("Live AI paused.")
        return
    if choice == "5":
        ai_usage.PAUSE_FILE.unlink(missing_ok=True)
        print("Live AI resumed with your previous settings. Refresh PETHS Bulletin.")
        return
    if choice == "3":
        if input("Type REMOVE to disconnect Claude > ").strip() == "REMOVE":
            ring = ai_client.keychain()
            if ring.get_password(ai_client.SERVICE, ai_client.ACCOUNT) is not None:
                ring.delete_password(ai_client.SERVICE, ai_client.ACCOUNT)
            print("Removed the local key. Other server credentials, if configured, still apply.")
        return
    if choice not in {"1", "2"}:
        print("Setup cancelled.")
        return
    print("\nGet a workspace Developer API key at https://platform.claude.com/keys/api-keys")
    print("Paste it below and press Return. Nothing will appear as you paste.")
    with warnings.catch_warnings():
        warnings.simplefilter("error", getpass.GetPassWarning)
        key = getpass.getpass("Claude API key > ").strip()
    if not key:
        print("Setup cancelled.")
        return
    print("Checking model access…")
    save(key, choice == "2")
    print("Model access verified. Saved in Mac Keychain.")
    if ai_usage.paused():
        print("Live AI is still paused. Run this shortcut again and choose 5 when ready.")
        return
    print("Study Hub is configured." + (" Message analysis will start on the next sync." if choice == "2"
                                     else " Message analysis stays off."))
    print("Open Study Hub in PETHS Bulletin. Try a typed topic first.")


if __name__ == "__main__":
    try:
        main()
    except (EOFError, KeyboardInterrupt):
        print("\nSetup cancelled.")
    except ai_client.Unavailable as exc:
        sys.exit(str(exc))
    except Exception:
        sys.exit("Setup failed. Check that your login Keychain is unlocked and dependencies are installed.")
