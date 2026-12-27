import { join } from 'node:path';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

type Manifest = {
    name?: string;
    version?: string;
    license?: string | { type?: string };
    licenses?: Array<string | { type?: string }>;
    author?: string | { name?: string };
    repository?: string | { url?: string };
};

const LICENSE_FILE = /^(?:licen[cs]e|copying|notice)(?:[.-]|$)/iu;
const PACKAGE_FOLDER = /^((?:.*\/)?node_modules\/(?:@[^/]+\/)?[^/]+)\//u;

function readLicenseName(manifest: Manifest): string | undefined {
    const primary = typeof manifest.license === 'string' ? manifest.license : manifest.license?.type;
    if (primary !== undefined && primary.trim() !== '') return primary.trim();
    const names = (manifest.licenses ?? [])
        .map((entry) => (typeof entry === 'string' ? entry : entry.type)?.trim())
        .filter(Boolean);
    return names.length > 0 ? names.join(' OR ') : undefined;
}

function formatAttribution({ author, repository }: Manifest): string[] {
    const authorName = typeof author === 'string' ? author : author?.name;
    const address = typeof repository === 'string' ? repository : repository?.url;
    return [`Author: ${authorName ?? 'not named'}`, `Repository: ${address ?? 'not named'}`];
}

function readPackage(folder: string) {
    const manifest = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as Manifest;
    const name = manifest.name?.trim() ?? '';
    const version = manifest.version?.trim() ?? '';
    if (name === '' || version === '') throw new Error(`Missing package name or version in ${folder}/package.json.`);
    return { manifest, name, version };
}

function formatNotice(folder: string): [key: string, text: string] {
    const { manifest, name, version } = readPackage(folder);
    const texts = readdirSync(folder, { withFileTypes: true })
        .filter((file) => file.isFile() && LICENSE_FILE.test(file.name))
        .map((file) => file.name)
        .toSorted()
        .map((file) => readFileSync(join(folder, file), 'utf8'))
        .filter((text) => text.trim() !== '');
    const license = readLicenseName(manifest);
    if (license === undefined && texts.length === 0) throw new Error(`${name} ${version} names no license.`);
    const heading = [`## ${name} ${version}`, `License: ${license ?? 'see the text below'}`];
    if (texts.length === 0) heading.push(...formatAttribution(manifest));
    return [`${name}@${version}`, [...heading, ...texts].join('\n\n')];
}

const [metafilePath, outputPath] = process.argv.slice(2) as [string, string];
const { inputs } = JSON.parse(readFileSync(metafilePath, 'utf8')) as { inputs: Record<string, unknown> };
const folders = new Set(
    Object.keys(inputs).flatMap((input) => PACKAGE_FOLDER.exec(input.replaceAll('\\', '/'))?.[1] ?? []),
);
const notices = new Map<string, string>();
for (const folder of [...folders].toSorted()) {
    const [key, text] = formatNotice(folder);
    const earlier = notices.get(key);
    if (earlier !== undefined && earlier !== text)
        throw new Error(`Conflicting license notices for ${key} in ${folder}.`);
    notices.set(key, text);
}
const sections = notices
    .keys()
    .toArray()
    .toSorted()
    .map((key) => notices.get(key));
writeFileSync(outputPath, `# Third-party notices\n\n${sections.join('\n\n')}\n`);
