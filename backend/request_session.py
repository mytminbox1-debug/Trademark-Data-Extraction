"""
Backwards-compatible entrypoint wrapper.
Delegates execution to the production-ready modular architecture in main.py.
"""
from backend.main import main

if __name__ == "__main__":
    main()
