import { NextResponse } from 'next/server';
import { parseDocument } from '@/lib/openai/doc-parse';
import { loadVertical } from '@/lib/config/loader';

export const dynamic = 'force-dynamic';
/** Vision on a phone photo realistically takes 5-15s, well past the default. */
export const maxDuration = 60;

const MAX_BYTES = 12 * 1024 * 1024;
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'];

export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const file = form.get('file');
    const vertical = String(form.get('vertical') ?? 'movers');

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'No file was uploaded.' }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: 'That file is over 12 MB. A photo of the page is usually enough.' },
        { status: 413 },
      );
    }
    if (!ACCEPTED.includes(file.type)) {
      return NextResponse.json(
        { error: `Unsupported file type "${file.type || 'unknown'}". Use a photo or a PDF.` },
        { status: 415 },
      );
    }

    const dataUrl = `data:${file.type};base64,${Buffer.from(await file.arrayBuffer()).toString('base64')}`;
    const parsed = await parseDocument(dataUrl, file.type, loadVertical(vertical));

    return NextResponse.json(parsed, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Could not read that document: ${err.message}`
            : 'Could not read that document.',
      },
      { status: 500 },
    );
  }
}
