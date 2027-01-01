// The parts of `tools/memory.sh` that Blood cannot do itself. Both of its programs link this file. The page
// lat.md/development.md says how the search works.
#define _GNU_SOURCE
#include <fcntl.h>
#include <immintrin.h>
#include <signal.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/prctl.h>
#include <sys/resource.h>
#include <sys/syscall.h>
#include <sys/uio.h>
#include <sys/wait.h>
#include <unistd.h>

#include "rsa_values.h"

typedef unsigned __int128 u128;

// Both programs: the secret with this name. It comes from the name alone, so both make the same one, and
// a longer one starts with the shorter one. It goes into `out` byte by byte and leaves no copy.
__attribute__((noinline)) void memory_secret(const uint8_t *name, size_t name_len, volatile uint8_t *out, size_t len) {
    uint64_t seed = 0x6e6f626c65;
    for (size_t i = 0; i < name_len; i++) seed = (seed ^ name[i]) * 0x100000001b3;
    for (size_t i = 0; i < len; i++) {
        uint64_t z = seed + (i + 1) * 0x9e3779b97f4a7c15;
        z = (z ^ (z >> 30)) * 0xbf58476d1ce4e5b9;
        z = (z ^ (z >> 27)) * 0x94d049bb133111eb;
        out[i] = (uint8_t)((z ^ (z >> 31)) >> 24);
    }
}

// Both programs: a value of `rsa_values.h`, such as `p`, written byte by byte as above. Gives its length, and writes nothing without room.
__attribute__((noinline)) uint64_t memory_rsa_value(const uint8_t *name, size_t name_len, volatile uint8_t *out, size_t len) {
    for (int i = 0; i < RSA_VALUES; i++) {
        if (strlen(rsa_values[i].name) != name_len || memcmp(rsa_values[i].name, name, name_len)) continue;
        if (len < rsa_values[i].len) return rsa_values[i].len;
        memory_secret(name, name_len, out, rsa_values[i].len);
        for (uint32_t at = 0; at < rsa_values[i].len; at++) out[at] ^= rsa_values[i].masked[at];
        return rsa_values[i].len;
    }
    return 0;
}

// The program that makes the calls.

__attribute__((noinline)) void memory_wipe(volatile uint8_t *bytes, size_t len) {
    for (size_t i = 0; i < len; i++) bytes[i] = 0;
}

static __attribute__((always_inline)) inline long call_kernel(long number, long a, long b, long c) {
    long result;
    __asm__ volatile("syscall" : "=a"(result) : "a"(number), "D"(a), "S"(b), "d"(c) : "rcx", "r11", "memory");
    return result;
}

// Says what ran and which secrets the program still holds, then stops until the search is done. It uses
// no other function and almost no stack, because it would overwrite there what the search looks for.
__attribute__((noinline)) void memory_stop(const uint8_t *after, size_t after_len, const uint8_t *held, size_t held_len) {
    static struct iovec parts[4];
    static uintptr_t stack;
    static char newline = '\n';
    stack = (uintptr_t)__builtin_frame_address(0);
    parts[0] = (struct iovec){&stack, sizeof(stack)};
    parts[1] = (struct iovec){(void *)after, after_len};
    parts[2] = (struct iovec){&newline, 1};
    parts[3] = (struct iovec){(void *)held, held_len};
    call_kernel(SYS_writev, 1, (long)parts, 4);
    call_kernel(SYS_kill, call_kernel(SYS_getpid, 0, 0, 0), SIGSTOP, 0);
}

// The program that searches.

enum { MAX_VALUES = 512, MAX_CHUNKS = 1 << 19, SLOTS = 1 << 21 };

static struct { char name[64]; uint32_t chunks; } values[MAX_VALUES];
static struct { uint64_t bytes; uint32_t value, offset; } chunks[MAX_CHUNKS];
static uint32_t slots[SLOTS]; // The place in `chunks` plus 1, by a hash of the bytes.
static uint32_t value_count, chunk_count;

static uint32_t slot_of(uint64_t bytes) { return (uint32_t)((bytes * 0x9e3779b97f4a7c15) >> 43); }

static void die(const char *message) {
    fprintf(stderr, "error: %s\n", message);
    exit(3);
}

static void add_chunk(uint64_t bytes, uint32_t value, uint32_t offset) {
    // Eight equal bytes are padding and no secret.
    if (bytes == (bytes & 0xff) * 0x0101010101010101) return;
    uint32_t slot = slot_of(bytes);
    for (; slots[slot]; slot = (slot + 1) % SLOTS) {
        if (chunks[slots[slot] - 1].bytes == bytes) return;
    }
    if (chunk_count == MAX_CHUNKS) die("too many values");
    chunks[chunk_count].bytes = bytes;
    chunks[chunk_count].value = value;
    chunks[chunk_count].offset = offset;
    slots[slot] = ++chunk_count;
    values[value].chunks++;
}

void memory_forget(void) {
    memset(slots, 0, sizeof(slots));
    value_count = chunk_count = 0;
}

// Looks for each 8 bytes of the value on their own, because the compiler often keeps only a part of it.
// Each is also looked for in the other byte order, of 8 bytes and of 4.
void memory_add(const uint8_t *name, size_t name_len, const uint8_t *bytes, size_t len) {
    if (value_count == MAX_VALUES || name_len >= sizeof(values[0].name)) die("too many values, or a long name");
    values[value_count].chunks = 0;
    snprintf(values[value_count].name, sizeof(values[0].name), "%.*s", (int)name_len, name);
    for (size_t at = 0; at + 8 <= len; at += 8) {
        uint64_t chunk;
        memcpy(&chunk, bytes + at, 8);
        uint64_t reversed = __builtin_bswap64(chunk);
        add_chunk(chunk, value_count, (uint32_t)at);
        add_chunk(reversed, value_count, (uint32_t)at);
        add_chunk(reversed << 32 | reversed >> 32, value_count, (uint32_t)at);
    }
    value_count++;
}

// Adds every value of the RSA key that is secret.
void memory_add_rsa(void) {
    static uint8_t bytes[sizeof(rsa_values[0].masked)];
    for (int i = RSA_FIRST_SECRET; i < RSA_VALUES; i++) {
        const uint8_t *name = (const uint8_t *)rsa_values[i].name;
        size_t name_len = strlen(rsa_values[i].name);
        memory_add(name, name_len, bytes, memory_rsa_value(name, name_len, bytes, sizeof(bytes)));
    }
}

static int is_held(const char *held, const char *name) {
    size_t len = strlen(name);
    for (const char *at = held; (at = strstr(at, name)); at += len) {
        if ((at == held || at[-1] == ',') && (at[len] == ',' || !at[len])) return 1;
    }
    return 0;
}

// Searches all memory of the stopped program. A secret that the program still holds may be at one place
// outside of the stack, and has to be there, else the search sees nothing. A call "leak on the <place>" has to leave its leak
// at that place and nowhere else. Returns the number of leaks that nobody planted.
static uint32_t search(pid_t pid, const char *call, const char *after, const char *held, uintptr_t stack) {
    static uint64_t place[MAX_VALUES];
    static uint8_t buffer[(1 << 20) + 8];
    uint32_t leaks = 0, reported = 0, planted_found = 0;
    const char *planted = strstr(call, "leak on the ");
    if (planted) planted += strlen("leak on the ");
    char path[64], line[512];
    memset(place, 0, sizeof(place));
    snprintf(path, sizeof(path), "/proc/%d/mem", pid);
    int memory = open(path, O_RDONLY | O_CLOEXEC);
    snprintf(path, sizeof(path), "/proc/%d/maps", pid);
    FILE *maps = fopen(path, "re");
    if (memory < 0 || !maps) die("the memory of the program cannot be read");

    while (fgets(line, sizeof(line), maps)) {
        uintptr_t start, end;
        char rights[5];
        if (sscanf(line, "%lx-%lx %4s", &start, &end, rights) != 3) die("a line of the memory map is not clear");
        // The pages of the kernel, such as [vvar], cannot be read and hold no memory of the program.
        if (rights[0] != 'r' || strstr(line, "[v")) continue;
        int on_stack = start <= stack && stack < end;

        for (uintptr_t base = start; base < end; base += sizeof(buffer) - 8) {
            size_t want = end - base < sizeof(buffer) ? end - base : sizeof(buffer);
            ssize_t got = pread(memory, buffer, want, (off_t)base);
            if (got != (ssize_t)want) die("a part of the memory cannot be read");
            for (size_t i = 0; i + 8 <= want && i < sizeof(buffer) - 8; i++) {
                uint64_t bytes;
                memcpy(&bytes, buffer + i, 8);
                if (!bytes) continue;
                for (uint32_t slot = slot_of(bytes); slots[slot]; slot = (slot + 1) % SLOTS) {
                    uint32_t found = slots[slot] - 1;
                    if (chunks[found].bytes != bytes) continue;
                    uint32_t value = chunks[found].value, offset = chunks[found].offset;
                    uintptr_t at = base + i;
                    if (!on_stack && is_held(held, values[value].name) && (!place[value] || place[value] == at - offset)) {
                        place[value] = at - offset;
                        break;
                    }
                    // `wipe_stack` reaches 64 KB below the caller, and only `wipe_deep_stack` more.
                    const char *where = !on_stack ? "heap" : at < stack && stack - at > 65536 ? "deep stack" : "stack";
                    int expected = planted && !strcmp(planted, where);
                    if (expected) planted_found++;
                    else leaks++;
                    if (reported++ < 8) {
                        fprintf(stderr, "%s: %s, after %s: bytes %u to %u of \"%s\" are on the %s", expected ? "planted" : "error", call, after, offset, offset + 7, values[value].name, where);
                        if (on_stack) fprintf(stderr, ", %ld bytes below the caller", (long)(stack - at));
                        fputc('\n', stderr);
                    }
                    break;
                }
            }
        }
    }
    fclose(maps);
    close(memory);

    for (uint32_t value = 0; value < value_count; value++) {
        if (values[value].chunks && !place[value] && is_held(held, values[value].name)) {
            fprintf(stderr, "error: %s, after %s: the search did not find \"%s\", which the program holds\n", call, after, values[value].name);
            exit(3);
        }
    }
    if (planted && !planted_found) {
        fprintf(stderr, "error: %s, after %s: the search did not find the planted leak on the %s\n", call, after, planted);
        exit(3);
    }
    return leaks;
}

// Starts `program` with an empty environment and the name of a call, and searches its memory each time that
// it stops. Returns the number of leaks that nobody planted, and adds the number of stops to `stops`.
uint32_t memory_run(const uint8_t *program, size_t program_len, const uint8_t *call, size_t call_len, uint64_t *stops, size_t stops_len) {
    char path[4096], name[64], message[256];
    int pipes[2];
    uint32_t leaks = 0, ran = 0;
    if (program_len >= sizeof(path) || call_len >= sizeof(name) || stops_len != 1) die("a name is too long");
    snprintf(path, sizeof(path), "%.*s", (int)program_len, program);
    snprintf(name, sizeof(name), "%.*s", (int)call_len, call);
    if (pipe2(pipes, O_CLOEXEC)) die("no pipe");

    pid_t pid = fork();
    if (pid < 0) die("no second process");
    if (!pid) {
        struct rlimit none = {0, 0};
        char *arguments[] = {path, name, NULL}, *environment[] = {NULL};
        setrlimit(RLIMIT_CORE, &none);
        prctl(PR_SET_PDEATHSIG, SIGKILL);
        dup2(pipes[1], 1);
        execve(path, arguments, environment);
        _exit(127);
    }
    close(pipes[1]);

    for (;;) {
        int status;
        if (waitpid(pid, &status, WUNTRACED) != pid) die("the program is lost");
        if (!WIFSTOPPED(status)) {
            close(pipes[0]);
            if (!WIFEXITED(status) || WEXITSTATUS(status) || !ran) {
                fprintf(stderr, "error: %s: the program failed\n", name);
                exit(3);
            }
            *stops += ran;
            return leaks;
        }
        uintptr_t stack;
        ssize_t len = read(pipes[0], message, sizeof(message) - 1);
        if (len < (ssize_t)sizeof(stack) + 1) die("the program stopped without a message");
        message[len] = 0;
        memcpy(&stack, message, sizeof(stack));
        char *after = message + sizeof(stack), *held = strchr(after, '\n');
        if (!held) die("the message of the program is not clear");
        *held++ = 0;
        leaks += search(pid, name, after, held, stack);
        ran++;
        kill(pid, SIGCONT);
    }
}

// What the search needs and the public functions of Blood do not give.

// The state of SHA-256 after one block. Whoever has it for the padded key can make authentication codes.
void memory_sha256_block(const uint8_t *block, size_t block_len, uint8_t *out, size_t out_len) {
    uint32_t k[64], w[64], h[8], s[8];
    if (block_len != 64 || out_len != 32) die("a wrong length for SHA-256");
    // The constants are the first 32 bits after the point of the square and the cube roots of the primes.
    for (uint32_t prime = 2, i = 0; i < 64; prime++) {
        uint32_t factor = 2;
        while (factor * factor <= prime && prime % factor) factor++;
        if (factor * factor <= prime) continue;
        uint64_t square = 0, cube = 0;
        for (uint64_t bit = 1ull << 38; bit; bit >>= 1) {
            if ((u128)(square | bit) * (square | bit) <= (u128)prime << 64) square |= bit;
            if (bit < 1ull << 36 && (u128)(cube | bit) * (cube | bit) * (cube | bit) <= (u128)prime << 96) cube |= bit;
        }
        if (i < 8) h[i] = s[i] = (uint32_t)square;
        k[i++] = (uint32_t)cube;
    }
#define ROTATE(x, n) ((x) >> (n) | (x) << (32 - (n)))
    for (int i = 0; i < 64; i++) {
        if (i < 16) {
            memcpy(&w[i], block + 4 * i, 4);
            w[i] = __builtin_bswap32(w[i]);
        } else {
            uint32_t a = w[i - 15], b = w[i - 2];
            w[i] = w[i - 16] + (ROTATE(a, 7) ^ ROTATE(a, 18) ^ a >> 3) + w[i - 7] + (ROTATE(b, 17) ^ ROTATE(b, 19) ^ b >> 10);
        }
        uint32_t t = s[7] + (ROTATE(s[4], 6) ^ ROTATE(s[4], 11) ^ ROTATE(s[4], 25)) + ((s[4] & s[5]) ^ (~s[4] & s[6])) + k[i] + w[i];
        uint32_t u = (ROTATE(s[0], 2) ^ ROTATE(s[0], 13) ^ ROTATE(s[0], 22)) + ((s[0] & s[1]) ^ (s[0] & s[2]) ^ (s[1] & s[2]));
        memmove(s + 1, s, 28);
        s[4] += t;
        s[0] = t + u;
    }
#undef ROTATE
    for (int i = 0; i < 8; i++) s[i] += h[i];
    memcpy(out, s, 32);
}

// The round keys of AES, and then `in` encrypted with them.
__attribute__((target("aes"))) void memory_aes(const uint8_t *key, size_t key_len, const uint8_t *in, size_t in_len, uint8_t *out, size_t out_len) {
    uint32_t words[60], n = (uint32_t)key_len / 4, rounds = n + 6, constant = 1;
    if ((n != 4 && n != 8) || in_len != 16 || out_len != 16 * (rounds + 2)) die("a wrong length for AES");
    memcpy(words, key, key_len);
    for (uint32_t i = n; i < 4 * (rounds + 1); i++) {
        uint32_t word = words[i - 1];
        if (i % n == 0 || (n == 8 && i % n == 4)) {
            word = (uint32_t)_mm_cvtsi128_si32(_mm_aeskeygenassist_si128(_mm_set1_epi32((int)word), 0));
        }
        if (i % n == 0) {
            word = (word >> 8 | word << 24) ^ constant;
            constant = constant << 1 ^ (constant >> 7) * 0x11b;
        }
        words[i] = words[i - n] ^ word;
    }
    __m128i state = _mm_xor_si128(_mm_loadu_si128((const __m128i *)in), _mm_loadu_si128((const __m128i *)words));
    for (uint32_t i = 1; i < rounds; i++) state = _mm_aesenc_si128(state, _mm_loadu_si128((const __m128i *)(words + 4 * i)));
    state = _mm_aesenclast_si128(state, _mm_loadu_si128((const __m128i *)(words + 4 * rounds)));
    memcpy(out, words, 16 * (rounds + 1));
    _mm_storeu_si128((__m128i *)(out + 16 * (rounds + 1)), state);
}

// The number `a * b + c` of 64 bytes, and then the same modulo the order of Ed25519, the lowest byte first.
void memory_ed25519_scalar(const uint8_t *a, size_t a_len, const uint8_t *b, size_t b_len, const uint8_t *c, size_t c_len, uint8_t *out, size_t out_len) {
    static const uint64_t order[4] = {0x5812631a5cf5d3ed, 0x14def9dea2f79cd6, 0, 0x1000000000000000};
    uint64_t x[4], y[4], wide[8] = {0}, rest[4] = {0};
    if (a_len != 32 || b_len != 32 || c_len != 64 || out_len != 96) die("a wrong length for Ed25519");
    memcpy(x, a, 32);
    memcpy(y, b, 32);
    memcpy(wide, c, 64);
    for (int i = 0; i < 4; i++) {
        u128 carry = 0;
        for (int j = 0; i + j < 8; j++) {
            carry += (j < 4 ? (u128)x[i] * y[j] : 0) + wide[i + j];
            wide[i + j] = (uint64_t)carry;
            carry >>= 64;
        }
    }
    for (int bit = 511; bit >= 0; bit--) {
        uint64_t less[4];
        for (int i = 3; i > 0; i--) rest[i] = rest[i] << 1 | rest[i - 1] >> 63;
        rest[0] = rest[0] << 1 | (wide[bit / 64] >> (bit % 64) & 1);
        u128 borrow = 0;
        for (int i = 0; i < 4; i++) {
            u128 difference = (u128)rest[i] - order[i] - borrow;
            less[i] = (uint64_t)difference;
            borrow = difference >> 64 & 1;
        }
        if (!borrow) memcpy(rest, less, 32);
    }
    memcpy(out, wide, 64);
    memcpy(out + 64, rest, 32);
}
