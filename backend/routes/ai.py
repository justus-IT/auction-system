"""
ai.py - Server-side AI helpers for the auction application.
"""

import json
import os

from flask import Blueprint, jsonify, request
from openai import OpenAI

from backend.database import get_db
from backend.routes.auth import require_auth
from backend.utils.helpers import sanitize_text

ai_bp = Blueprint('ai', __name__, url_prefix='/api/ai')


def _extract_json_object(text):
    text = (text or '').strip()
    if not text:
        return None

    try:
        return json.loads(text)
    except json.JSONDecodeError:
        start = text.find('{')
        end = text.rfind('}')
        if start == -1 or end == -1 or end <= start:
            return None
        try:
            return json.loads(text[start:end + 1])
        except json.JSONDecodeError:
            return None


def _category_fallback(title, description, categories):
    haystack = f"{title} {description}".lower()
    keyword_map = {
        'Electronics': ['phone', 'laptop', 'tablet', 'camera', 'monitor', 'console', 'tv'],
        'Fashion': ['shirt', 'dress', 'shoe', 'jacket', 'bag', 'fashion', 'coat'],
        'Art & Collectibles': ['painting', 'art', 'sculpture', 'collectible', 'vintage', 'rare'],
        'Vehicles': ['car', 'vehicle', 'truck', 'motorbike', 'motorcycle', 'van', 'suv'],
        'Home & Garden': ['sofa', 'table', 'chair', 'garden', 'kitchen', 'bed', 'furniture'],
        'Sports & Outdoors': ['bike', 'fitness', 'sports', 'outdoor', 'tent', 'ball', 'gym'],
        'Jewelry & Watches': ['watch', 'ring', 'necklace', 'bracelet', 'jewelry', 'diamond'],
        'Books & Media': ['book', 'novel', 'magazine', 'vinyl', 'dvd', 'media'],
        'Toys & Hobbies': ['toy', 'lego', 'game', 'drone', 'hobby', 'rc'],
    }

    for category in categories:
        for keyword in keyword_map.get(category, []):
            if keyword in haystack:
                return category
    return ''


@ai_bp.route('/generate-listing', methods=['POST'])
@require_auth
def generate_listing():
    api_key = os.environ.get('OPENAI_API_KEY')
    if not api_key:
        return jsonify({'error': 'AI generation is not configured. Set OPENAI_API_KEY to enable it.'}), 503

    data = request.get_json(silent=True) or {}
    title = sanitize_text(data.get('title', ''), 120)
    description = sanitize_text(data.get('description', ''), 2000)
    category_hint = sanitize_text(data.get('category', ''), 80)

    if not title and not description:
        return jsonify({'error': 'Provide at least a title or description to generate a listing.'}), 400

    conn = get_db()
    categories = [row['name'] for row in conn.execute("SELECT name FROM categories ORDER BY name").fetchall()]
    conn.close()

    model = os.environ.get('OPENAI_MODEL', 'gpt-5-mini')
    client = OpenAI(api_key=api_key)

    allowed_categories = categories or ['Other']
    schema = {
        'type': 'object',
        'additionalProperties': False,
        'properties': {
            'title': {
                'type': 'string',
                'description': 'A concise, specific auction title under 120 characters.',
            },
            'description': {
                'type': 'string',
                'description': 'A polished auction description in 2 to 4 short paragraphs.',
            },
            'category_name': {
                'type': 'string',
                'enum': allowed_categories,
                'description': 'The single best category from the allowed list.',
            },
            'confidence_note': {
                'type': 'string',
                'description': 'One short sentence explaining the category choice.',
            },
        },
        'required': ['title', 'description', 'category_name', 'confidence_note'],
    }

    system_prompt = (
        "You help sellers prepare auction listings. "
        "Improve clarity and buyer confidence, but stay faithful to the user's actual input. "
        "Do not invent condition, brand, age, authenticity, warranty, accessories, provenance, or technical specifications."
    )
    user_prompt = f"""
Create a stronger auction listing draft using the seller's text below.

Rules:
- Keep the title under 120 characters.
- The description should be helpful, polished, and easy to scan.
- Use only one category from this list: {", ".join(allowed_categories)}
- If the seller input is sparse, improve wording conservatively rather than making up facts.

Seller input:
Title: {title or "(none provided)"}
Description: {description or "(none provided)"}
Current category hint: {category_hint or "(none provided)"}
""".strip()

    try:
        response = client.responses.create(
            model=model,
            input=[
                {'role': 'system', 'content': [{'type': 'input_text', 'text': system_prompt}]},
                {'role': 'user', 'content': [{'type': 'input_text', 'text': user_prompt}]},
            ],
            store=False,
            text={
                'format': {
                    'type': 'json_schema',
                    'name': 'auction_listing_suggestion',
                    'schema': schema,
                    'strict': True,
                }
            },
        )
    except Exception:
        return jsonify({'error': 'The AI service could not generate a listing right now.'}), 502

    parsed = _extract_json_object(getattr(response, 'output_text', ''))
    if not parsed:
        return jsonify({'error': 'The AI service returned an unexpected response.'}), 502

    category_name = sanitize_text(parsed.get('category_name', ''), 80)
    if category_name not in allowed_categories:
        category_name = category_hint if category_hint in allowed_categories else ''
    if not category_name:
        category_name = _category_fallback(title, description, allowed_categories)

    generated_title = sanitize_text(parsed.get('title', '') or title, 120)
    generated_description = sanitize_text(parsed.get('description', '') or description, 3000)
    confidence_note = sanitize_text(parsed.get('confidence_note', ''), 240)

    if not generated_title:
        generated_title = title or 'Auction Item'
    if not generated_description:
        generated_description = description or 'Seller-provided details were too limited for a richer AI draft.'
    if not category_name:
        category_name = category_hint if category_hint in allowed_categories else 'Other'
    if not confidence_note:
        confidence_note = 'The category was selected from the item wording and seller context.'

    return jsonify({
        'title': generated_title,
        'description': generated_description,
        'category_name': category_name,
        'confidence_note': confidence_note,
        'model': model,
    }), 200
