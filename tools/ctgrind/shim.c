// The requests of Valgrind are macros with inline assembly, so Blood cannot make them itself.
// The method is from tools/ctgrind of https://github.com/anomalyco/blood.
#include <stddef.h>
#include <stdint.h>
#include <valgrind/memcheck.h>
#include <valgrind/valgrind.h>

__attribute__((noinline)) void ctgrind_mark(void *bytes, size_t len) {
    (void)VALGRIND_MAKE_MEM_UNDEFINED(bytes, len);
}

__attribute__((noinline)) void ctgrind_unmark(void *bytes, size_t len) {
    (void)VALGRIND_MAKE_MEM_DEFINED(bytes, len);
}

__attribute__((noinline)) uint64_t ctgrind_unmark_number(uint64_t number) {
    (void)VALGRIND_MAKE_MEM_DEFINED(&number, sizeof(number));
    __asm__ volatile("" : "+m"(number) : : "memory");
    return number;
}

__attribute__((noinline)) uint32_t ctgrind_running(void) { return (uint32_t)RUNNING_ON_VALGRIND; }

// The sizes of the secret numbers of RSA. AWS-LC treats them as public, and says so beside each of these functions: who knows `n` knows
// how large its primes are. It loops over them everywhere, so each loop would be a report. Valgrind calls these three in place of the
// functions of AWS-LC, and they mark only the size. A branch on the number itself is still reported.
struct number { uint64_t *words; int width, max, negative, flags; };

int I_WRAP_SONAME_FNNAME_ZU(NONE, anomaly_awslc_bn_minimal_width)(const struct number *number) {
    OrigFn original;
    int width;
    VALGRIND_GET_ORIG_FN(original);
    CALL_FN_W_W(width, original, number);
    (void)VALGRIND_MAKE_MEM_DEFINED(&width, sizeof(width));
    return width;
}

unsigned I_WRAP_SONAME_FNNAME_ZU(NONE, anomaly_awslc_BN_num_bits)(const struct number *number) {
    OrigFn original;
    unsigned bits;
    VALGRIND_GET_ORIG_FN(original);
    CALL_FN_W_W(bits, original, number);
    (void)VALGRIND_MAKE_MEM_DEFINED(&bits, sizeof(bits));
    return bits;
}

void I_WRAP_SONAME_FNNAME_ZU(NONE, anomaly_awslc_bn_set_minimal_width)(struct number *number) {
    OrigFn original;
    VALGRIND_GET_ORIG_FN(original);
    CALL_FN_v_W(original, number);
    (void)VALGRIND_MAKE_MEM_DEFINED(&number->width, sizeof(number->width));
}
