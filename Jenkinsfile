
pipeline {
    agent any

    environment {
        IMAGE_NAME = 'ishimwesteven/smart-it-issue-reporting'
        DOCKERHUB_CREDENTIALS = 'dockerhub-credentials'

        KUBECONFIG = '/var/lib/jenkins/.kube/config'
        K8S_CONTEXT = 'siti-deployment'
        K8S_NAMESPACE = 'siti'
        K8S_DEPLOYMENT = 'smart-it-app'

        APP_URL = 'http://192.168.49.2:30081'
    }

    options {
        skipDefaultCheckout()
        disableConcurrentBuilds()
        timestamps()
        timeout(time: 30, unit: 'MINUTES')
    }

    triggers {
        pollSCM('H/2 * * * *')
    }

    stages {

        stage('Checkout') {
            steps {
                checkout scm

                script {
                    env.SHORT_COMMIT = sh(
                        script: 'git rev-parse --short HEAD',
                        returnStdout: true
                    ).trim()

                    env.APP_VERSION = sh(
                        script: 'node -p "require(\'./package.json\').version"',
                        returnStdout: true
                    ).trim()

                    env.IMAGE_TAG = "${env.APP_VERSION}-${env.BUILD_NUMBER}-${env.SHORT_COMMIT}"

                    env.SMOKE_CONTAINER = "siti-smoke-${env.BUILD_NUMBER}"
                }

                sh '''
                    echo "Application version: $APP_VERSION"
                    echo "Git commit: $SHORT_COMMIT"
                    echo "Docker image tag: $IMAGE_TAG"

                    git log -1 --oneline
                '''
            }
        }

        stage('Install Dependencies') {
            steps {
                sh '''
                    node --version
                    npm --version

                    npm ci
                '''
            }
        }

        stage('Validate Source Code') {
            steps {
                sh '''
                    node --check src/database.js
                    node --check src/app.js
                    node --check src/server.js
                    node --check public/app.js
                    node --check tests/app.test.js

                    echo "Source code validation successful"
                '''
            }
        }

        stage('Automated Testing') {
            steps {
                sh '''
                    npm run test:coverage -- \
                        --json \
                        --outputFile=test-results.json
                '''
            }

            post {
                always {
                    archiveArtifacts(
                        artifacts: 'test-results.json,coverage/**/*',
                        allowEmptyArchive: true
                    )
                }
            }
        }

        stage('Build Docker Image') {
            steps {
                sh '''
                    docker build \
                        -t "$IMAGE_NAME:$IMAGE_TAG" .

                    docker image inspect \
                        "$IMAGE_NAME:$IMAGE_TAG"

                    echo "Docker image built successfully"
                '''
            }
        }

        stage('Container Smoke Test') {
            steps {
                sh '''
                    docker run -d \
                        --name "$SMOKE_CONTAINER" \
                        "$IMAGE_NAME:$IMAGE_TAG"

                    for attempt in $(seq 1 30); do

                        if docker exec \
                            -e EXPECTED_VERSION="$APP_VERSION" \
                            "$SMOKE_CONTAINER" \
                            node -e "fetch('http://127.0.0.1:3000/health', {signal: AbortSignal.timeout(5000)}).then(r => {if (!r.ok) throw new Error('Unhealthy'); return r.json()}).then(d => {if (d.status !== 'healthy' || d.database !== 'connected' || d.version !== process.env.EXPECTED_VERSION) throw new Error('Verification failed'); console.log(d)}).catch(e => {console.error(e); process.exit(1)})" \
                            2>/dev/null; then

                            echo "Container smoke test passed"
                            exit 0
                        fi

                        echo "Waiting for application: $attempt/30"
                        sleep 2
                    done

                    echo "Container smoke test failed"

                    docker logs "$SMOKE_CONTAINER"

                    exit 1
                '''
            }

            post {
                always {
                    sh '''
                        docker rm -f "$SMOKE_CONTAINER" || true
                    '''
                }
            }
        }

        stage('Publish Docker Image') {
            steps {
                withCredentials([
                    usernamePassword(
                        credentialsId: env.DOCKERHUB_CREDENTIALS,
                        usernameVariable: 'DOCKER_USER',
                        passwordVariable: 'DOCKER_TOKEN'
                    )
                ]) {
                    sh '''
                        set +x

                        export DOCKER_CONFIG="$(mktemp -d)"

                        trap 'rm -rf "$DOCKER_CONFIG"' EXIT

                        printf '%s' "$DOCKER_TOKEN" | \
                            docker login \
                            --username "$DOCKER_USER" \
                            --password-stdin

                        docker push "$IMAGE_NAME:$IMAGE_TAG"

                        docker tag \
                            "$IMAGE_NAME:$IMAGE_TAG" \
                            "$IMAGE_NAME:latest"

                        docker push "$IMAGE_NAME:latest"

                        docker logout

                        echo "Docker image publishing successful"
                    '''
                }
            }
        }

        stage('Deploy to Kubernetes') {
            steps {
                sh '''
                    echo "===================================="
                    echo "Starting Kubernetes deployment"
                    echo "Namespace: $K8S_NAMESPACE"
                    echo "Deployment: $K8S_DEPLOYMENT"
                    echo "New image: $IMAGE_NAME:$IMAGE_TAG"
                    echo "===================================="

                    kubectl --context "$K8S_CONTEXT" \
                        set image deployment/"$K8S_DEPLOYMENT" \
                        smart-it-app="$IMAGE_NAME:$IMAGE_TAG" \
                        -n "$K8S_NAMESPACE"

                    kubectl --context "$K8S_CONTEXT" \
                        rollout status deployment/"$K8S_DEPLOYMENT" \
                        -n "$K8S_NAMESPACE" \
                        --timeout=300s

                    echo "Kubernetes deployment successful"
                '''
            }
        }

        stage('Verify Deployment') {
            steps {
                sh '''
                    echo "Verifying Kubernetes deployment"

                    DEPLOYED_IMAGE=$(kubectl --context "$K8S_CONTEXT" \
                        get deployment "$K8S_DEPLOYMENT" \
                        -n "$K8S_NAMESPACE" \
                        -o jsonpath='{.spec.template.spec.containers[0].image}')

                    echo "Expected image: $IMAGE_NAME:$IMAGE_TAG"
                    echo "Deployed image: $DEPLOYED_IMAGE"

                    test "$DEPLOYED_IMAGE" = "$IMAGE_NAME:$IMAGE_TAG"

                    kubectl --context "$K8S_CONTEXT" \
                        get deployments -n "$K8S_NAMESPACE"

                    kubectl --context "$K8S_CONTEXT" \
                        get pods -n "$K8S_NAMESPACE"

                    kubectl --context "$K8S_CONTEXT" \
                        get services -n "$K8S_NAMESPACE"

                    node -e "fetch(process.env.APP_URL + '/health', {signal: AbortSignal.timeout(10000)}).then(r => {if (!r.ok) throw new Error('HTTP failure'); return r.json()}).then(d => {console.log(d); if (d.status !== 'healthy' || d.database !== 'connected' || d.version !== process.env.APP_VERSION) throw new Error('Deployment verification failed')}).catch(e => {console.error(e); process.exit(1)})"

                    echo "===================================="
                    echo "Deployment verification successful"
                    echo "Deployed image: $DEPLOYED_IMAGE"
                    echo "Application version: $APP_VERSION"
                    echo "Application URL: $APP_URL"
                    echo "===================================="
                '''
            }
        }
    }

    post {
        success {
            echo '===================================='
            echo 'CI/CD PIPELINE COMPLETED SUCCESSFULLY'
            echo "Application version: ${env.APP_VERSION}"
            echo "Published image: ${env.IMAGE_NAME}:${env.IMAGE_TAG}"
            echo "Kubernetes namespace: ${env.K8S_NAMESPACE}"
            echo "Application URL: ${env.APP_URL}"
            echo '===================================='
        }

        failure {
            echo '===================================='
            echo 'CI/CD PIPELINE FAILED'
            echo 'Check the Jenkins console output'
            echo '===================================='
        }

        always {
            echo "Build number: ${env.BUILD_NUMBER}"
            echo "Build result: ${currentBuild.currentResult}"
        }
    }
}

