/*
 * The calls of AWS-LC, and of the reference code of Argon2, for `noble_blood.awslc`. EARLY PRE-ALPHA and UNAUDITED. Do not use in production.
 *
 * Every function gives NB_DONE, NB_REFUSED for an input that everybody can see is wrong, or NB_FAILED when AWS-LC
 * itself fails, such as without memory. It holds no state between two calls, draws no random bytes, and clears the
 * error queue of AWS-LC, which could hold what an earlier call left. `sys.blood` declares the same functions.
 *
 * AWS-LC wipes what it allocates when it frees it. Each secret in a variable of this file is wiped here.
 */

#include <stdint.h>
#include <string.h>

#include <argon2.h>
#include <openssl/aead.h>
#include <openssl/base.h>
#include <openssl/bn.h>
#include <openssl/curve25519.h>
#include <openssl/digest.h>
#include <openssl/ec.h>
#include <openssl/ec_key.h>
#include <openssl/ecdh.h>
#include <openssl/ecdsa.h>
#include <openssl/err.h>
#include <openssl/evp.h>
#include <openssl/experimental/kem_deterministic_api.h>
#include <openssl/hkdf.h>
#include <openssl/hmac.h>
#include <openssl/mem.h>
#include <openssl/nid.h>
#include <openssl/sha.h>

#ifndef OPENSSL_IS_AWSLC
#error "noble_blood.awslc needs the headers of AWS-LC"
#endif

#define NB_DONE 1
#define NB_REFUSED 0
#define NB_FAILED (-1)

#define NB_COORDINATE 32
#define NB_COMPRESSED 33
#define NB_SIGNATURE 64
#define NB_ML_KEM_SEED 64
#define NB_ML_KEM_RANDOMNESS 32
#define NB_ML_KEM_SHARED 32
#define NB_ML_DSA_SEED 32

static int32_t finish(int32_t status) {
    ERR_clear_error();
    return status;
}

/* AWS-LC gets a pointer that is not NULL, also for no bytes. */
static const uint8_t *bytes_or_empty(const uint8_t *bytes, size_t len) {
    static const uint8_t empty = 0;
    return len == 0 ? &empty : bytes;
}

/* The numbers are the ones of `hash_number` in awslc.blood. */
static const EVP_MD *hash_of(uint32_t hash) {
    switch (hash) {
        case 1: return EVP_sha256();
        case 2: return EVP_sha384();
        case 3: return EVP_sha512();
        case 4: return EVP_sha3_224();
        case 5: return EVP_sha3_256();
        case 6: return EVP_sha3_384();
        case 7: return EVP_sha3_512();
        case 8: return EVP_keccak256();
        default: return NULL;
    }
}

int32_t noble_blood_digest(uint32_t hash, const uint8_t *data, size_t data_len, uint8_t *out, size_t out_len) {
    const EVP_MD *md = hash_of(hash);
    if (md == NULL || out_len != EVP_MD_size(md)) return NB_FAILED;
    int ok = EVP_Digest(bytes_or_empty(data, data_len), data_len, out, NULL, md, NULL);
    return finish(ok == 1 ? NB_DONE : NB_FAILED);
}

int32_t noble_blood_shake256(const uint8_t *data, size_t data_len, uint8_t *out, size_t out_len) {
    EVP_MD_CTX *ctx = EVP_MD_CTX_new();
    int ok = ctx != NULL && EVP_DigestInit_ex(ctx, EVP_shake256(), NULL) == 1 &&
             EVP_DigestUpdate(ctx, bytes_or_empty(data, data_len), data_len) == 1 &&
             EVP_DigestFinalXOF(ctx, out, out_len) == 1;
    EVP_MD_CTX_free(ctx);
    return finish(ok ? NB_DONE : NB_FAILED);
}

/*
 * A running SHA-2 as its eight words and the bytes that it has read, a multiple of a block. The struct of AWS-LC is
 * public, so the words go in and out, and no pointer leaves C.
 */
int32_t noble_blood_sha2_blocks(uint32_t hash, uint8_t *words, size_t words_len, uint64_t read, const uint8_t *data, size_t data_len, uint8_t *out, size_t out_len) {
    const EVP_MD *md = hash_of(hash);
    int ok = 0;
    if (md == NULL || hash > 3 || read % EVP_MD_block_size(md) != 0) return NB_FAILED;

    if (hash == 1) {
        SHA256_CTX ctx;
        if (words_len != sizeof(ctx.h) || SHA256_Init(&ctx) != 1) return NB_FAILED;
        if (read != 0) memcpy(ctx.h, words, words_len);
        ctx.Nl = (uint32_t)(read << 3);
        ctx.Nh = (uint32_t)(read >> 29);
        ok = SHA256_Update(&ctx, bytes_or_empty(data, data_len), data_len);
        if (out_len == 0) memcpy(words, ctx.h, words_len);
        else ok = ok && out_len == SHA256_DIGEST_LENGTH && SHA256_Final(out, &ctx);
        OPENSSL_cleanse(&ctx, sizeof(ctx));
    } else {
        SHA512_CTX ctx;
        if (words_len != sizeof(ctx.h) || (hash == 2 ? SHA384_Init(&ctx) : SHA512_Init(&ctx)) != 1) return NB_FAILED;
        if (read != 0) memcpy(ctx.h, words, words_len);
        ctx.Nl = read << 3;
        ctx.Nh = read >> 61;
        ok = SHA512_Update(&ctx, bytes_or_empty(data, data_len), data_len);
        if (out_len == 0) memcpy(words, ctx.h, words_len);
        else ok = ok && out_len == EVP_MD_size(md) && (hash == 2 ? SHA384_Final(out, &ctx) : SHA512_Final(out, &ctx));
        OPENSSL_cleanse(&ctx, sizeof(ctx));
    }
    return finish(ok ? NB_DONE : NB_FAILED);
}

int32_t noble_blood_hmac(uint32_t hash, const uint8_t *key, size_t key_len, const uint8_t *data, size_t data_len, uint8_t *out, size_t out_len) {
    const EVP_MD *md = hash_of(hash);
    unsigned int written = 0;
    if (md == NULL || out_len != EVP_MD_size(md)) return NB_FAILED;
    int ok = HMAC(md, bytes_or_empty(key, key_len), key_len, bytes_or_empty(data, data_len), data_len, out, &written) != NULL;
    return finish(ok && written == out_len ? NB_DONE : NB_FAILED);
}

int32_t noble_blood_hkdf_expand(uint32_t hash, const uint8_t *key, size_t key_len, const uint8_t *info, size_t info_len, uint8_t *out, size_t out_len) {
    const EVP_MD *md = hash_of(hash);
    if (md == NULL) return NB_FAILED;
    int ok = HKDF_expand(out, out_len, md, bytes_or_empty(key, key_len), key_len, bytes_or_empty(info, info_len), info_len);
    return finish(ok == 1 ? NB_DONE : NB_FAILED);
}

int32_t noble_blood_pbkdf2(uint32_t hash, const uint8_t *password, size_t password_len, const uint8_t *salt, size_t salt_len, uint32_t iterations, uint8_t *out, size_t out_len) {
    const EVP_MD *md = hash_of(hash);
    if (md == NULL || iterations == 0) return NB_FAILED;
    int ok = PKCS5_PBKDF2_HMAC((const char *)bytes_or_empty(password, password_len), password_len, bytes_or_empty(salt, salt_len), salt_len, iterations, md, out_len, out);
    return finish(ok == 1 ? NB_DONE : NB_FAILED);
}

/* The numbers are the ones of `argon2_number` in awslc.blood. All lanes run in this thread, one after the other. */
int32_t noble_blood_argon2(uint32_t kind, const uint8_t *password, size_t password_len, const uint8_t *salt, size_t salt_len, const uint8_t *secret, size_t secret_len, const uint8_t *extra, size_t extra_len, uint32_t memory_kib, uint32_t passes, uint32_t lanes, uint8_t *out, size_t out_len) {
    static const argon2_type types[] = {Argon2_d, Argon2_i, Argon2_id};
    if (kind < 1 || kind > 3) return NB_FAILED;
    if (password_len > UINT32_MAX || salt_len > UINT32_MAX || secret_len > UINT32_MAX || extra_len > UINT32_MAX || out_len > UINT32_MAX) return NB_FAILED;

    /* The pointers of the context are not const, but without a flag to wipe the input nothing writes to them. */
    argon2_context context = {
        .out = out, .outlen = (uint32_t)out_len,
        .pwd = (uint8_t *)bytes_or_empty(password, password_len), .pwdlen = (uint32_t)password_len,
        .salt = (uint8_t *)bytes_or_empty(salt, salt_len), .saltlen = (uint32_t)salt_len,
        .secret = (uint8_t *)bytes_or_empty(secret, secret_len), .secretlen = (uint32_t)secret_len,
        .ad = (uint8_t *)bytes_or_empty(extra, extra_len), .adlen = (uint32_t)extra_len,
        .t_cost = passes, .m_cost = memory_kib, .lanes = lanes, .threads = 1,
        .version = ARGON2_VERSION_13, .flags = ARGON2_DEFAULT_FLAGS,
    };
    int status = argon2_ctx(&context, types[kind - 1]);
    if (status == ARGON2_OK) return NB_DONE;
    return status == ARGON2_MEMORY_ALLOCATION_ERROR ? NB_REFUSED : NB_FAILED;
}

/* Of all that AWS-LC refuses here, only the missing memory is no bug of the caller. */
int32_t noble_blood_scrypt(const uint8_t *password, size_t password_len, const uint8_t *salt, size_t salt_len, uint32_t cost_log2, uint32_t block_size, uint32_t lanes, uint8_t *out, size_t out_len) {
    if (cost_log2 > 63) return NB_FAILED;
    ERR_clear_error();
    int ok = EVP_PBE_scrypt((const char *)bytes_or_empty(password, password_len), password_len, bytes_or_empty(salt, salt_len), salt_len, UINT64_C(1) << cost_log2, block_size, lanes, SIZE_MAX, out, out_len);
    if (ok == 1) return finish(NB_DONE);
    return finish(ERR_GET_REASON(ERR_peek_last_error()) == ERR_R_MALLOC_FAILURE ? NB_REFUSED : NB_FAILED);
}

/* The numbers are the ones of `cipher_number` in awslc.blood. */
static const EVP_AEAD *cipher_of(uint32_t cipher) {
    switch (cipher) {
        case 1: return EVP_aead_aes_128_gcm();
        case 2: return EVP_aead_aes_256_gcm();
        case 3: return EVP_aead_chacha20_poly1305();
        case 4: return EVP_aead_xchacha20_poly1305();
        default: return NULL;
    }
}

static int cipher_start(EVP_AEAD_CTX *ctx, uint32_t cipher, size_t key_len, const uint8_t *key, size_t nonce_len) {
    const EVP_AEAD *aead = cipher_of(cipher);
    EVP_AEAD_CTX_zero(ctx);
    return aead != NULL && key_len == EVP_AEAD_key_length(aead) && nonce_len == EVP_AEAD_nonce_length(aead) &&
           EVP_AEAD_max_overhead(aead) == 16 && EVP_AEAD_CTX_init(ctx, aead, key, key_len, 16, NULL) == 1;
}

int32_t noble_blood_encrypt(uint32_t cipher, const uint8_t *key, size_t key_len, const uint8_t *nonce, size_t nonce_len, const uint8_t *extra, size_t extra_len, const uint8_t *message, size_t message_len, uint8_t *out, size_t out_len) {
    EVP_AEAD_CTX ctx;
    size_t written = 0;
    int ok = cipher_start(&ctx, cipher, key_len, key, nonce_len) &&
             EVP_AEAD_CTX_seal(&ctx, out, &written, out_len, nonce, nonce_len, bytes_or_empty(message, message_len), message_len, bytes_or_empty(extra, extra_len), extra_len) == 1 &&
             written == out_len;
    EVP_AEAD_CTX_cleanup(&ctx);
    OPENSSL_cleanse(&ctx, sizeof(ctx));
    return finish(ok ? NB_DONE : NB_FAILED);
}

/* A wrong tag is the only thing that EVP_AEAD_CTX_open can refuse here, because every length is checked before. */
int32_t noble_blood_decrypt(uint32_t cipher, const uint8_t *key, size_t key_len, const uint8_t *nonce, size_t nonce_len, const uint8_t *extra, size_t extra_len, const uint8_t *ciphertext, size_t ciphertext_len, uint8_t *out, size_t out_len) {
    EVP_AEAD_CTX ctx;
    uint8_t none = 0;
    size_t written = 0;
    int32_t status = NB_FAILED;
    if (ciphertext_len >= 16 && out_len == ciphertext_len - 16 && cipher_start(&ctx, cipher, key_len, key, nonce_len)) {
        int ok = EVP_AEAD_CTX_open(&ctx, out_len == 0 ? &none : out, &written, out_len, nonce, nonce_len, ciphertext, ciphertext_len, bytes_or_empty(extra, extra_len), extra_len);
        status = ok == 1 && written == out_len ? NB_DONE : NB_REFUSED;
        EVP_AEAD_CTX_cleanup(&ctx);
        OPENSSL_cleanse(&ctx, sizeof(ctx));
    }
    if (status != NB_DONE && out_len > 0) OPENSSL_cleanse(out, out_len);
    return finish(status);
}

int32_t noble_blood_ed25519_public_key(const uint8_t *seed, size_t seed_len, uint8_t *out, size_t out_len) {
    uint8_t expanded[ED25519_PRIVATE_KEY_LEN];
    if (seed_len != ED25519_SEED_LEN || out_len != ED25519_PUBLIC_KEY_LEN) return NB_FAILED;
    ED25519_keypair_from_seed(out, expanded, seed);
    OPENSSL_cleanse(expanded, sizeof(expanded));
    return finish(NB_DONE);
}

int32_t noble_blood_ed25519_sign(const uint8_t *seed, size_t seed_len, const uint8_t *message, size_t message_len, uint8_t *out, size_t out_len) {
    uint8_t expanded[ED25519_PRIVATE_KEY_LEN];
    uint8_t public_key[ED25519_PUBLIC_KEY_LEN];
    if (seed_len != ED25519_SEED_LEN || out_len != ED25519_SIGNATURE_LEN) return NB_FAILED;
    ED25519_keypair_from_seed(public_key, expanded, seed);
    int ok = ED25519_sign(out, bytes_or_empty(message, message_len), message_len, expanded);
    OPENSSL_cleanse(expanded, sizeof(expanded));
    return finish(ok == 1 ? NB_DONE : NB_FAILED);
}

int32_t noble_blood_ed25519_verify(const uint8_t *public_key, size_t public_key_len, const uint8_t *message, size_t message_len, const uint8_t *signature, size_t signature_len) {
    if (public_key_len != ED25519_PUBLIC_KEY_LEN || signature_len != ED25519_SIGNATURE_LEN) return NB_FAILED;
    int ok = ED25519_verify(bytes_or_empty(message, message_len), message_len, signature, public_key);
    return finish(ok == 1 ? NB_DONE : NB_REFUSED);
}

int32_t noble_blood_x25519_public_key(const uint8_t *secret, size_t secret_len, uint8_t *out, size_t out_len) {
    if (secret_len != X25519_PRIVATE_KEY_LEN || out_len != X25519_PUBLIC_VALUE_LEN) return NB_FAILED;
    X25519_public_from_private(out, secret);
    return finish(NB_DONE);
}

/* X25519 gives zero, and nothing else is refused, for the few public keys of a small order. */
int32_t noble_blood_x25519(const uint8_t *secret, size_t secret_len, const uint8_t *public_key, size_t public_key_len, uint8_t *out, size_t out_len) {
    if (secret_len != X25519_PRIVATE_KEY_LEN || public_key_len != X25519_PUBLIC_VALUE_LEN || out_len != X25519_SHARED_KEY_LEN) return NB_FAILED;
    int ok = X25519(out, secret, public_key);
    return finish(ok == 1 ? NB_DONE : NB_REFUSED);
}

/* The numbers are the ones of `curve_number` in awslc.blood. The groups are constants of AWS-LC. */
static const EC_GROUP *curve_of(uint32_t curve) {
    switch (curve) {
        case 1: return EC_group_p256();
        case 2: return EC_group_secp256k1();
        default: return NULL;
    }
}

/* The point of a compressed public key, or NULL. AWS-LC takes other forms too, but none of them has 33 bytes. */
static EC_POINT *read_point(const EC_GROUP *group, const uint8_t *public_key, size_t public_key_len, int32_t *status) {
    *status = NB_FAILED;
    if (public_key_len != NB_COMPRESSED) return NULL;
    EC_POINT *point = EC_POINT_new(group);
    if (point == NULL) return NULL;
    *status = NB_REFUSED;
    if ((public_key[0] == 2 || public_key[0] == 3) && EC_POINT_oct2point(group, point, public_key, public_key_len, NULL) == 1) return point;
    EC_POINT_free(point);
    return NULL;
}

/* The caller checked that the secret key is from 1 to the order minus 1, and AWS-LC checks it again. */
static EC_KEY *read_secret_key(const EC_GROUP *group, const uint8_t *secret, size_t secret_len) {
    if (secret_len != NB_COORDINATE) return NULL;
    EC_KEY *key = EC_KEY_new();
    BIGNUM *number = BN_bin2bn(secret, secret_len, NULL);
    int ok = key != NULL && number != NULL && EC_KEY_set_group(key, group) == 1 && EC_KEY_set_private_key(key, number) == 1;
    BN_clear_free(number);
    if (ok) return key;
    EC_KEY_free(key);
    return NULL;
}

int32_t noble_blood_curve_public_key(uint32_t curve, const uint8_t *secret, size_t secret_len, uint8_t *out, size_t out_len) {
    const EC_GROUP *group = curve_of(curve);
    if (group == NULL || out_len != NB_COMPRESSED) return NB_FAILED;
    EC_KEY *key = read_secret_key(group, secret, secret_len);
    EC_POINT *point = EC_POINT_new(group);
    int ok = key != NULL && point != NULL && EC_POINT_mul(group, point, EC_KEY_get0_private_key(key), NULL, NULL, NULL) == 1 &&
             EC_POINT_point2oct(group, point, POINT_CONVERSION_COMPRESSED, out, out_len, NULL) == NB_COMPRESSED;
    EC_POINT_free(point);
    EC_KEY_free(key);
    return finish(ok ? NB_DONE : NB_FAILED);
}

int32_t noble_blood_ecdh(uint32_t curve, const uint8_t *secret, size_t secret_len, const uint8_t *public_key, size_t public_key_len, uint8_t *out, size_t out_len) {
    const EC_GROUP *group = curve_of(curve);
    int32_t status = NB_FAILED;
    if (group == NULL || out_len != NB_COORDINATE) return NB_FAILED;
    EC_POINT *point = read_point(group, public_key, public_key_len, &status);
    if (point == NULL) return finish(status);
    EC_KEY *key = read_secret_key(group, secret, secret_len);
    int ok = key != NULL && ECDH_compute_key(out, out_len, point, key, NULL) == NB_COORDINATE;
    EC_KEY_free(key);
    EC_POINT_free(point);
    return finish(ok ? NB_DONE : NB_FAILED);
}

/* Everything here is public. The digest has 32 bytes, and the signature is `r` and then `s`. */
int32_t noble_blood_ecdsa_verify(uint32_t curve, const uint8_t *public_key, size_t public_key_len, const uint8_t *digest, size_t digest_len, const uint8_t *signature, size_t signature_len) {
    const EC_GROUP *group = curve_of(curve);
    int32_t status = NB_FAILED;
    if (group == NULL || digest_len != 32 || signature_len != NB_SIGNATURE) return NB_FAILED;
    EC_POINT *point = read_point(group, public_key, public_key_len, &status);
    if (point == NULL) return finish(status);

    status = NB_FAILED;
    EC_KEY *key = EC_KEY_new();
    ECDSA_SIG *numbers = ECDSA_SIG_new();
    BIGNUM *r = BN_bin2bn(signature, NB_COORDINATE, NULL);
    BIGNUM *s = BN_bin2bn(signature + NB_COORDINATE, NB_COORDINATE, NULL);
    if (key != NULL && numbers != NULL && r != NULL && s != NULL && EC_KEY_set_group(key, group) == 1 && EC_KEY_set_public_key(key, point) == 1 &&
        ECDSA_SIG_set0(numbers, r, s) == 1) {
        r = NULL;
        s = NULL;
        status = ECDSA_do_verify(digest, digest_len, numbers, key) == 1 ? NB_DONE : NB_REFUSED;
    }
    BN_free(r);
    BN_free(s);
    ECDSA_SIG_free(numbers);
    EC_KEY_free(key);
    EC_POINT_free(point);
    return finish(status);
}

static int ml_kem_of(uint32_t size) {
    switch (size) {
        case 512: return NID_MLKEM512;
        case 768: return NID_MLKEM768;
        case 1024: return NID_MLKEM1024;
        default: return NID_undef;
    }
}

/* The key pair of the seed `d` and then `z` of FIPS 203. */
static EVP_PKEY *ml_kem_key(uint32_t size, const uint8_t *seed, size_t seed_len) {
    EVP_PKEY *key = NULL;
    EVP_PKEY_CTX *ctx = EVP_PKEY_CTX_new_id(EVP_PKEY_KEM, NULL);
    int ok = seed_len == NB_ML_KEM_SEED && ctx != NULL && EVP_PKEY_CTX_kem_set_params(ctx, ml_kem_of(size)) == 1 &&
             EVP_PKEY_keygen_init(ctx) == 1 && EVP_PKEY_keygen_deterministic(ctx, &key, seed, &seed_len) == 1;
    EVP_PKEY_CTX_free(ctx);
    if (ok) return key;
    EVP_PKEY_free(key);
    return NULL;
}

int32_t noble_blood_ml_kem_public_key(uint32_t size, const uint8_t *seed, size_t seed_len, uint8_t *out, size_t out_len) {
    EVP_PKEY *key = ml_kem_key(size, seed, seed_len);
    size_t written = out_len;
    int ok = key != NULL && EVP_PKEY_get_raw_public_key(key, out, &written) == 1 && written == out_len;
    EVP_PKEY_free(key);
    return finish(ok ? NB_DONE : NB_FAILED);
}

/* Section 7.2 of FIPS 203 refuses a public key with a number that is not below q. AWS-LC checks that by itself. */
int32_t noble_blood_ml_kem_encapsulate(uint32_t size, const uint8_t *public_key, size_t public_key_len, const uint8_t *randomness, size_t randomness_len, uint8_t *ciphertext, size_t ciphertext_len, uint8_t *shared, size_t shared_len) {
    int32_t status = NB_FAILED;
    if (randomness_len != NB_ML_KEM_RANDOMNESS || shared_len != NB_ML_KEM_SHARED) return NB_FAILED;
    EVP_PKEY *key = EVP_PKEY_kem_new_raw_public_key(ml_kem_of(size), public_key, public_key_len);
    EVP_PKEY_CTX *ctx = key == NULL ? NULL : EVP_PKEY_CTX_new(key, NULL);
    size_t written = ciphertext_len, shared_written = shared_len;
    if (ctx != NULL) {
        if (EVP_PKEY_public_check(ctx) != 1) status = NB_REFUSED;
        else if (EVP_PKEY_encapsulate_deterministic(ctx, ciphertext, &written, shared, &shared_written, randomness, &randomness_len) == 1 &&
                 written == ciphertext_len && shared_written == shared_len) status = NB_DONE;
    }
    EVP_PKEY_CTX_free(ctx);
    EVP_PKEY_free(key);
    return finish(status);
}

int32_t noble_blood_ml_kem_decapsulate(uint32_t size, const uint8_t *seed, size_t seed_len, const uint8_t *ciphertext, size_t ciphertext_len, uint8_t *shared, size_t shared_len) {
    if (shared_len != NB_ML_KEM_SHARED) return NB_FAILED;
    EVP_PKEY *key = ml_kem_key(size, seed, seed_len);
    EVP_PKEY_CTX *ctx = key == NULL ? NULL : EVP_PKEY_CTX_new(key, NULL);
    size_t written = shared_len;
    int ok = ctx != NULL && EVP_PKEY_decapsulate(ctx, shared, &written, ciphertext, ciphertext_len) == 1 && written == shared_len;
    EVP_PKEY_CTX_free(ctx);
    EVP_PKEY_free(key);
    return finish(ok ? NB_DONE : NB_FAILED);
}

static int ml_dsa_of(uint32_t size) {
    switch (size) {
        case 44: return NID_MLDSA44;
        case 65: return NID_MLDSA65;
        case 87: return NID_MLDSA87;
        default: return NID_undef;
    }
}

/* AWS-LC also takes the long secret key of FIPS 204 here, so the length of the seed is checked first. */
int32_t noble_blood_ml_dsa_public_key(uint32_t size, const uint8_t *seed, size_t seed_len, uint8_t *out, size_t out_len) {
    if (seed_len != NB_ML_DSA_SEED) return NB_FAILED;
    EVP_PKEY *key = EVP_PKEY_pqdsa_new_raw_private_key(ml_dsa_of(size), seed, seed_len);
    size_t written = out_len;
    int ok = key != NULL && EVP_PKEY_get_raw_public_key(key, out, &written) == 1 && written == out_len;
    EVP_PKEY_free(key);
    return finish(ok ? NB_DONE : NB_FAILED);
}

/* The pure version with an empty context, because nothing sets another one. Everything here is public. */
int32_t noble_blood_ml_dsa_verify(uint32_t size, const uint8_t *public_key, size_t public_key_len, const uint8_t *message, size_t message_len, const uint8_t *signature, size_t signature_len) {
    int32_t status = NB_FAILED;
    EVP_PKEY *key = EVP_PKEY_pqdsa_new_raw_public_key(ml_dsa_of(size), public_key, public_key_len);
    EVP_MD_CTX *ctx = EVP_MD_CTX_new();
    if (key != NULL && ctx != NULL && EVP_DigestVerifyInit(ctx, NULL, NULL, NULL, key) == 1) {
        status = EVP_DigestVerify(ctx, signature, signature_len, bytes_or_empty(message, message_len), message_len) == 1 ? NB_DONE : NB_REFUSED;
    }
    EVP_MD_CTX_free(ctx);
    EVP_PKEY_free(key);
    return finish(status);
}
