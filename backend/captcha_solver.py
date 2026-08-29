import re
import base64
from Crypto.PublicKey import RSA
from Crypto.Cipher import PKCS1_v1_5


def solve_math_captcha(question: str) -> str:
    """
    Parses and solves math & positional CAPTCHA questions returned by IP India API.
    Supports addition, subtraction, multiplication, and positional index questions.
    """
    try:
        if not question:
            return "0"

        question_lower = question.lower()
        nums = list(map(int, re.findall(r"-?\d+", question)))

        if "+" in question:
            return str(nums[0] + nums[1])
        elif "-" in question:
            return str(nums[0] - nums[1])
        elif "*" in question or "x" in question_lower:
            return str(nums[0] * nums[1])
        elif "first" in question_lower:
            return str(nums[0])
        elif "second" in question_lower:
            return str(nums[1])
        elif "third" in question_lower:
            return str(nums[2])
        elif "fourth" in question_lower:
            return str(nums[3])
        elif "last" in question_lower:
            return str(nums[-1])

        return str(nums[0]) if nums else "0"
    except Exception as e:
        print(f"[ERROR] Failed to solve CAPTCHA '{question}': {e}")
        return "0"


def rsa_encrypt(text: str, public_key_pem: str) -> str:
    """
    Encrypts string input using RSA PKCS#1 v1.5 padding and base64 encodes the output.
    """
    try:
        key = RSA.import_key(public_key_pem)
        cipher = PKCS1_v1_5.new(key)
        encrypted_bytes = cipher.encrypt(str(text).encode("utf-8"))
        return base64.b64encode(encrypted_bytes).decode("utf-8")
    except Exception as e:
        print(f"[ERROR] RSA Encryption failed for text '{text}': {e}")
        return ""
