# cal-link

A one-page site (GitHub Pages: https://arikw.github.io/cal-link/) that shows one event (or task) and offers the ways to add it
to a calendar: the phone's calendar app (Android intent), Google Calendar, an `.ics` file (Thunderbird, Apple
Calendar) and Outlook.

The event rides in the link's `#fragment`, which browsers never send to a server: GitHub only serves the static files.
The fragment is base64url of UTF-8 lines: `1`, title, date `YYYYMMDD`, start `HHMM` or empty, end `HHMM` or empty,
location or empty; times are local to Asia/Jerusalem.

A task uses the same page: lines `2`, title, due date `YYYYMMDD` or empty, due time `HHMM` or empty, notes or empty.
It offers an `.ics` file with a VTODO (TaskDav on the phone, Thunderbird) and copying the text.

The page is in English; add `?he` (or `?lang=he`) before the `#` for Hebrew (right-to-left), e.g.
`https://arikw.github.io/cal-link/?he#<fragment>`.

Shorter links: versions `3` (event) and `4` (task) carry the same lines in a compact encoding instead of UTF-8. A
byte below `0x80` is that ASCII character, `0xE0`–`0xFA` is a Hebrew letter (א–ת), and `0xFF` is followed by one
character in UTF-8 (anything else, emoji included). Hebrew text then takes about a third less room in the link.

```python
def pack(text):  # then base64url without the "=" padding
    out = bytearray()
    for ch in text:
        o = ord(ch)
        if o < 0x80: out.append(o)
        elif 0x5D0 <= o <= 0x5EA: out.append(0xE0 + o - 0x5D0)
        else: out += b"\xff" + ch.encode()
    return bytes(out)
```

Compressed: when it comes out shorter (longer texts), the packed bytes may be compressed with raw DEFLATE (no header,
no checksum: `zlib.compressobj(9, zlib.DEFLATED, -15)`), and the fragment then starts with `~`:
`#~<base64url of the compressed bytes>`. A maker should try both and keep the shorter.

On Android the page also offers the phone's app, through an `intent:` link (action `INSERT`, type
`vnd.android.cursor.item/event` or `vnd.android.cursor.item/task`), and opens it by itself after 3 seconds unless the
screen is touched.

Any program can make these links: build the lines, encode them, and append them after `#`.
